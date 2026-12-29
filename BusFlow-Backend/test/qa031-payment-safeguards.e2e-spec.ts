import { ServiceUnavailableException } from '@nestjs/common';
import { AppEnv, validatePaymentProductionSafeguards } from '../src/config/env';
import { UnconfiguredLivePaymentAdapter } from '../src/modules/payments/payment-gateway.adapter';

function baseProdEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    NODE_ENV: 'production',
    PORT: 4000,
    DATABASE_URL: 'postgresql://u:p@postgres:5432/busflow',
    DATABASE_READ_URL: 'postgresql://u:p@postgres:5432/busflow',
    REDIS_URL: 'redis://redis:6379',
    RABBITMQ_URL: 'amqp://u:p@rabbitmq:5672',
    RABBITMQ_CONNECT_TIMEOUT_MS: 5000,
    MINIO_ENDPOINT: 'minio',
    MINIO_PORT: 9000,
    MINIO_USE_SSL: false,
    MINIO_ACCESS_KEY: 'minio-key',
    MINIO_SECRET_KEY: 'minio-secret',
    MINIO_BUCKET: 'busflow',
    JWT_SECRET: 'a-very-strong-jwt-secret-32-chars-min',
    JWT_REFRESH_SECRET: 'a-very-strong-refresh-secret-32-chars',
    QR_HMAC_SECRET: 'a-very-strong-qr-hmac-secret-32-chars',
    PAYMENT_MODE: 'live',
    PAYMENT_PROVIDER: 'VNPAY',
    PAYMENT_WEBHOOK_SECRET: 'strong-production-webhook-secret-over-32-characters',
    PAYMENT_MERCHANT_ID: 'MERCHANT_001',
    PAYMENT_API_KEY: 'live-api-key-value',
    PAYMENT_API_URL: 'https://pay.vnpay.vn/vpcpay.html',
    REFUND_STALE_LEASE_SECONDS: 300,
    ...overrides,
  };
}

describe('QA-031: Production Payment Provider Safeguards', () => {
  it('blocks production live mode if PAYMENT_PROVIDER=SANDBOX', () => {
    expect(() =>
      validatePaymentProductionSafeguards(baseProdEnv({ PAYMENT_PROVIDER: 'SANDBOX' })),
    ).toThrow(/LIVE PAYMENT SAFEGUARD.*SANDBOX/i);
  });

  it('blocks production live mode if PAYMENT_WEBHOOK_SECRET is default or shorter than 32 chars', () => {
    expect(() =>
      validatePaymentProductionSafeguards(
        baseProdEnv({ PAYMENT_WEBHOOK_SECRET: 'busflow-sandbox-webhook-secret-2026' }),
      ),
    ).toThrow(/PAYMENT_WEBHOOK_SECRET/i);

    expect(() =>
      validatePaymentProductionSafeguards(baseProdEnv({ PAYMENT_WEBHOOK_SECRET: 'too-short-secret-1234' })),
    ).toThrow(/PAYMENT_WEBHOOK_SECRET/i);
  });

  it('blocks production live mode if merchant credentials are missing', () => {
    expect(() =>
      validatePaymentProductionSafeguards(baseProdEnv({ PAYMENT_MERCHANT_ID: '' })),
    ).toThrow(/PAYMENT_MERCHANT_ID/i);
  });

  it('allows production sandbox/demo mode explicitly and allows production live mode when all credentials are provided', () => {
    expect(() =>
      validatePaymentProductionSafeguards(baseProdEnv({ PAYMENT_MODE: 'sandbox', PAYMENT_PROVIDER: 'SANDBOX' })),
    ).not.toThrow();
    expect(() => validatePaymentProductionSafeguards(baseProdEnv())).not.toThrow();
  });

  it('UnconfiguredLivePaymentAdapter fails closed (503) and never falls back to simulated success', async () => {
    const adapter = new UnconfiguredLivePaymentAdapter('VNPAY');
    expect(adapter.isSandbox).toBe(false);
    expect(adapter.verifyWebhookSignature()).toBe(false);
    expect(adapter.parseWebhookOutcome()).toBeNull();
    await expect(adapter.createCheckout()).rejects.toThrow(ServiceUnavailableException);
    await expect(adapter.requestRefund()).rejects.toThrow(ServiceUnavailableException);
  });
});
