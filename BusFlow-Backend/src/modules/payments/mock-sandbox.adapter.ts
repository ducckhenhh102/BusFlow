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
  private nextRefundStatus: 'THANH_CONG' | 'CHO_HOAN' | 'LOI' | null = null;

  setNextRefundResult(status: 'THANH_CONG' | 'CHO_HOAN' | 'LOI' | null) {
    this.nextRefundStatus = status;
  }

  private getSecret(): string {
    return process.env.PAYMENT_WEBHOOK_SECRET || 'busflow-sandbox-webhook-secret-2026';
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
   * Any explicit non-empty/empty unrecognized value returns `null` and MUST be rejected by PaymentsService.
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
    const status = this.nextRefundStatus ?? 'THANH_CONG';
    this.nextRefundStatus = null;
    return {
      maGiaoDichHoan: `RF-${input.maGiaoDich.slice(0, 12)}-${Date.now()}`,
      status,
    };
  }
}
