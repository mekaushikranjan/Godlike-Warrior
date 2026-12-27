import crypto from 'crypto';

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(32).toString('hex')}`;
}

/**
 * Canonical signing format: HMAC-SHA256 of `${timestampSec}.${rawBody}`
 * Header value: `v1=<hex_digest>`
 */
export function signWebhookPayload(
  secret: string,
  timestampSec: number | string,
  rawBody: string
): string {
  const signedContent = `${timestampSec}.${rawBody}`;
  const digest = crypto.createHmac('sha256', secret).update(signedContent, 'utf8').digest('hex');
  return `v1=${digest}`;
}

export function verifyWebhookSignature(
  secret: string,
  timestampSec: number | string,
  rawBody: string,
  signatureHeader: string,
  toleranceSec = 300
): boolean {
  const ts = Number(timestampSec);
  if (!Number.isFinite(ts)) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > toleranceSec) {
    return false;
  }

  const expected = signWebhookPayload(secret, ts, rawBody);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(String(signatureHeader || ''), 'utf8');

  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
