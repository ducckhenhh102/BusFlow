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
}

export interface RefundResult {
  maGiaoDichHoan: string;
  status: 'THANH_CONG' | 'CHO_HOAN' | 'LOI';
}

export type NormalizedWebhookOutcome = 'THANH_CONG' | 'THAT_BAI' | 'CHO_XU_LY';

export interface PaymentGatewayAdapter {
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  verifyWebhookSignature(payload: Record<string, unknown>, signature: string): boolean;
  parseWebhookOutcome(payload: Record<string, unknown>): NormalizedWebhookOutcome | null;
  requestRefund(input: RefundInput): Promise<RefundResult>;
}
