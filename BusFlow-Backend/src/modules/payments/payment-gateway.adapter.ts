import { ServiceUnavailableException } from '@nestjs/common';

export const PAYMENT_GATEWAY_ADAPTER = 'PAYMENT_GATEWAY_ADAPTER';

export interface CheckoutInput {
  maDatVe: string;
  soTien: number;
  phuongThuc: string;
}

export interface CheckoutResult {
  paymentUrl: string;
  maGiaoDich: string;
}

export interface RefundInput {
  maGiaoDich: string;
  soTien: number;
  lyDo?: string;
  idempotencyKey?: string;
}

export interface RefundResult {
  maGiaoDichHoan: string;
  status: 'THANH_CONG' | 'CHO_HOAN' | 'LOI';
}

export type NormalizedWebhookOutcome = 'THANH_CONG' | 'THAT_BAI' | 'CHO_XU_LY';

export interface PaymentGatewayAdapter {
  readonly providerName: string;
  readonly isSandbox: boolean;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  verifyWebhookSignature(payload: Record<string, unknown>, signature: string): boolean;
  parseWebhookOutcome(payload: Record<string, unknown>): NormalizedWebhookOutcome | null;
  requestRefund(input: RefundInput): Promise<RefundResult>;
  inquireRefundStatus?(idempotencyKey: string): Promise<RefundResult | null>;
}

/**
 * Fail-closed adapter used in live production mode whenever a real merchant provider
 * integration has not been configured. Never falls back to MockSandboxPaymentAdapter.
 */
export class UnconfiguredLivePaymentAdapter implements PaymentGatewayAdapter {
  readonly isSandbox = false;

  constructor(public readonly providerName: string) {}

  async createCheckout(): Promise<CheckoutResult> {
    throw new ServiceUnavailableException(
      `Live payment provider '${this.providerName}' is not integrated/configured; refusing simulated checkout`,
    );
  }

  verifyWebhookSignature(): boolean {
    return false;
  }

  parseWebhookOutcome(): NormalizedWebhookOutcome | null {
    return null;
  }

  async requestRefund(): Promise<RefundResult> {
    throw new ServiceUnavailableException(
      `Live payment provider '${this.providerName}' is not integrated/configured; refusing simulated refund`,
    );
  }
}
