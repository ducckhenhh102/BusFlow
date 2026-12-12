import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

const getQrSecret = () => process.env.QR_HMAC_SECRET || 'busflow-qr-dev-secret-2026';

export function signTicketQr(maVe: string, maChuyen: string): string {
  const nonce = randomBytes(4).toString('hex');
  const sig = createHmac('sha256', getQrSecret())
    .update(`${maVe}:${maChuyen}:${nonce}`)
    .digest('hex')
    .slice(0, 16);
  return `BF.${maVe}.${nonce}.${sig}`;
}

export function verifyTicketQr(rawQr: string, maChuyen: string): { valid: boolean; maVe?: string } {
  const parts = rawQr.split('.');
  if (parts.length !== 4 || parts[0] !== 'BF') {
    return { valid: false };
  }
  const [, maVe, nonce, sig] = parts;
  if (!maVe || !nonce || !sig || sig.length !== 16) {
    return { valid: false };
  }
  const expected = createHmac('sha256', getQrSecret())
    .update(`${maVe}:${maChuyen}:${nonce}`)
    .digest('hex')
    .slice(0, 16);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { valid: false };
  }
  return { valid: true, maVe };
}
