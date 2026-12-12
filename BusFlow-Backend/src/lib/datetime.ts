const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

const vnDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: VN_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Returns the YYYY-MM-DD calendar date in Asia/Ho_Chi_Minh (UTC+7) for an instant.
 */
export function getVietnamDateString(date: Date): string {
  return vnDateFormatter.format(date);
}

/**
 * Parses a YYYY-MM-DD business date into midnight UTC for comparison with Prisma @db.Date fields.
 */
export function parseDateOnlyUtc(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/**
 * Parses an ISO datetime string. If no timezone offset is present (e.g. HTML datetime-local
 * '2027-01-01T08:00'), interprets it in Asia/Ho_Chi_Minh (+07:00) instead of server local TZ.
 */
export function normalizeVietnamDateTime(input: string): Date {
  const trimmed = input.trim();
  const hasOffset = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  if (hasOffset) {
    return new Date(trimmed);
  }
  const normalized = trimmed.length === 16 ? `${trimmed}:00+07:00` : `${trimmed}+07:00`;
  return new Date(normalized);
}
