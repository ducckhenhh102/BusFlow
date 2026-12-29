import { z } from 'zod';

const KNOWN_DEFAULT_WEBHOOK_SECRETS = new Set([
  'busflow-sandbox-webhook-secret-2026',
  'CHANGE_ME_RANDOM_WEBHOOK_SECRET_AT_LEAST_32_CHARS',
  'changeme',
  'secret',
]);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1),
  DATABASE_READ_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().min(1),
  RABBITMQ_URL: z.string().min(1),
  RABBITMQ_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(100).max(60000).default(5000),
  MINIO_ENDPOINT: z.string().min(1),
  MINIO_PORT: z.coerce.number().int().min(1).max(65535).default(9000),
  MINIO_USE_SSL: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  MINIO_ACCESS_KEY: z.string().min(1),
  MINIO_SECRET_KEY: z.string().min(1),
  MINIO_BUCKET: z.string().min(1).default('busflow'),
  JWT_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  QR_HMAC_SECRET: z.string().min(16),
  PAYMENT_MODE: z.enum(['sandbox', 'live']).default('sandbox'),
  PAYMENT_PROVIDER: z.enum(['SANDBOX', 'VNPAY', 'MOMO', 'PAYOS']).default('SANDBOX'),
  PAYMENT_WEBHOOK_SECRET: z.string().min(16),
  PAYMENT_MERCHANT_ID: z.string().optional().default(''),
  PAYMENT_API_KEY: z.string().optional().default(''),
  PAYMENT_API_URL: z.string().optional().default(''),
  REFUND_STALE_LEASE_SECONDS: z.coerce.number().int().min(1).max(86400).default(300),
});

export type AppEnv = z.infer<typeof envSchema> & {
  DATABASE_READ_URL: string;
};

let cachedEnv: AppEnv | null = null;

export function resetEnvCache() {
  cachedEnv = null;
}

export function validatePaymentProductionSafeguards(env: AppEnv): void {
  if (env.NODE_ENV !== 'production') return;

  if (env.PAYMENT_MODE === 'live') {
    if (env.PAYMENT_PROVIDER === 'SANDBOX') {
      throw new Error(
        'LIVE PAYMENT SAFEGUARD: MockSandboxPaymentAdapter (PAYMENT_PROVIDER=SANDBOX) is forbidden when NODE_ENV=production and PAYMENT_MODE=live',
      );
    }
    if (
      KNOWN_DEFAULT_WEBHOOK_SECRETS.has(env.PAYMENT_WEBHOOK_SECRET) ||
      env.PAYMENT_WEBHOOK_SECRET.length < 32
    ) {
      throw new Error(
        'LIVE PAYMENT SAFEGUARD: PAYMENT_WEBHOOK_SECRET must be a strong non-default secret (>= 32 chars) in production live mode',
      );
    }
    if (!env.PAYMENT_MERCHANT_ID.trim() || !env.PAYMENT_API_KEY.trim() || !env.PAYMENT_API_URL.trim()) {
      throw new Error(
        'LIVE PAYMENT SAFEGUARD: PAYMENT_MERCHANT_ID, PAYMENT_API_KEY, and PAYMENT_API_URL are required in production live mode',
      );
    }
  }
}

export function loadEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  const resolved: AppEnv = {
    ...parsed.data,
    DATABASE_READ_URL: parsed.data.DATABASE_READ_URL || parsed.data.DATABASE_URL,
  };
  validatePaymentProductionSafeguards(resolved);
  cachedEnv = resolved;
  return cachedEnv;
}
