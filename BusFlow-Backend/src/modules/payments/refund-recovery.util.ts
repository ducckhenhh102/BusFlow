import { Prisma } from '@prisma/client';

export const DEFAULT_REFUND_STALE_LEASE_SECONDS = 300;

/**
 * Reads the configured stale refund lease duration in seconds.
 * Validated by env.ts on boot; falls back to 300s if unset in isolated contexts.
 */
export function getRefundStaleLeaseSeconds(): number {
  const raw = process.env.REFUND_STALE_LEASE_SECONDS;
  if (!raw) return DEFAULT_REFUND_STALE_LEASE_SECONDS;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 86400) {
    return DEFAULT_REFUND_STALE_LEASE_SECONDS;
  }
  return parsed;
}

/**
 * Reads authoritative database server timestamp (`NOW()`) inside a Prisma transaction
 * so lease expiry and stale detection never depend on drifting application host clocks.
 */
export async function getDatabaseNow(tx: Prisma.TransactionClient): Promise<Date> {
  const rows = await tx.$queryRaw<Array<{ now: Date }>>`SELECT NOW() AS now`;
  return new Date(rows[0].now);
}
