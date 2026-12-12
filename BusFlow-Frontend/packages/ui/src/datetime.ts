const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

/**
 * Converts a browser datetime-local string ('2027-01-01T08:00') interpreted as Asia/Ho_Chi_Minh (+07:00)
 * into a canonical UTC ISO 8601 string ('2027-01-01T01:00:00.000Z').
 */
export function vietnamInputToIso(localValue: string): string {
  const trimmed = localValue.trim();
  if (!trimmed) return '';
  if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    return new Date(trimmed).toISOString();
  }
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  return new Date(`${withSeconds}+07:00`).toISOString();
}

/**
 * Formats an ISO string or Date strictly in Asia/Ho_Chi_Minh (UTC+7) regardless of browser timezone.
 */
export function formatVietnamDateTime(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}
