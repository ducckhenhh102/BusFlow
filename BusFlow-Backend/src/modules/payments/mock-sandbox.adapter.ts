import { Injectable } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import {
  CheckoutInput,
  CheckoutResult,
  NormalizedWebhookOutcome,
  PaymentGatewayAdapter,
  RefundInput,
  RefundResult,
} from './payment-gateway.adapter';

@Injectable()
export class MockSandboxPaymentAdapter implements PaymentGatewayAdapter {
  readonly providerName = 'SANDBOX';
  readonly isSandbox = true;

  private nextRefundStatus: 'THANH_CONG' | 'CHO_HOAN' | 'LOI' | null = null;
  private readonly refundLedger = new Map<string, RefundResult>();

  setNextRefundResult(status: 'THANH_CONG' | 'CHO_HOAN' | 'LOI' | null) {
    this.nextRefundStatus = status;
  }

  recordExternalRefundForTest(idempotencyKey: string, result: RefundResult) {
    this.refundLedger.set(idempotencyKey, result);
  }

  private getSecret(): string {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('PAYMENT_WEBHOOK_SECRET is required in production');
      }
      return 'busflow-sandbox-webhook-secret-2026';
    }
    return secret;
  }

  signPayload(payload: Record<string, unknown>): string {
    return createHmac('sha256', this.getSecret()).update(JSON.stringify(payload)).digest('hex');
  }

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    const maGiaoDich = `SBX-${randomUUID()}`;
    return {
      paymentUrl: `/sandbox-pay?maDatVe=${encodeURIComponent(input.maDatVe)}&maGiaoDich=${encodeURIComponent(maGiaoDich)}&soTien=${input.soTien}`,
      maGiaoDich,
    };
  }

  verifyWebhookSignature(payload: Record<string, unknown>, signature: string): boolean {
    if (!signature) return false;
    const expected = this.signPayload(payload);
    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /**
   * Normalizes SANDBOX webhook statuses into domain payment outcomes.
   * Sandbox-only legacy convention: when `trangThai` is strictly omitted (`undefined`),
   * SANDBOX treats the callback as `'THANH_CONG'` for compatibility with existing sandbox clients.
   * Any explicit unrecognized value returns `null` and MUST be rejected by PaymentsService.
   */
  parseWebhookOutcome(payload: Record<string, unknown>): NormalizedWebhookOutcome | null {
    const raw = payload.trangThai;
    if (raw === undefined) {
      return 'THANH_CONG';
    }
    if (typeof raw !== 'string') {
      return null;
    }
    const normalized = raw.trim().toUpperCase();
    if (normalized === 'THANH_CONG' || normalized === 'SUCCESS' || normalized === 'PAID') {
      return 'THANH_CONG';
    }
    if (
      normalized === 'THAT_BAI' ||
      normalized === 'FAILED' ||
      normalized === 'CANCELLED' ||
      normalized === 'HUY'
    ) {
      return 'THAT_BAI';
    }
    if (normalized === 'CHO_XU_LY' || normalized === 'PENDING') {
      return 'CHO_XU_LY';
    }
    return null;
  }

  async requestRefund(input: RefundInput): Promise<RefundResult> {
    if (input.idempotencyKey && this.refundLedger.has(input.idempotencyKey)) {
      const prior = this.refundLedger.get(input.idempotencyKey)!;
      if (prior.status === 'THANH_CONG') {
        return prior;
      }
    }

    const status = this.nextRefundStatus ?? 'THANH_CONG';
    this.nextRefundStatus = null;
    const result: RefundResult = {
      maGiaoDichHoan: `RF-${input.maGiaoDich.slice(0, 12)}-${Date.now()}-${randomUUID().slice(0, 6)}`,
      status,
    };
    if (input.idempotencyKey && status === 'THANH_CONG') {
      this.refundLedger.set(input.idempotencyKey, result);
    }
    return result;
  }

  async inquireRefundStatus(idempotencyKey: string): Promise<RefundResult | null> {
    return this.refundLedger.get(idempotencyKey) ?? null;
  }
}
