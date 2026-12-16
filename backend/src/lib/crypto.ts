import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import * as OTPAuth from 'otpauth';

const getEncryptionKey = (): Buffer => {
  const hex =
    process.env.DOCUMENT_ENCRYPTION_KEY ||
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  return Buffer.from(hex, 'hex');
};

export function encryptBuffer(plain: Buffer): { encrypted: Buffer; iv: string; tag: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
  };
}

export function decryptBuffer(encrypted: Buffer, ivHex: string, tagHex: string): Buffer {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

export function encryptText(plain: string): string {
  const { encrypted, iv, tag } = encryptBuffer(Buffer.from(plain, 'utf8'));
  return `${iv}:${tag}:${encrypted.toString('hex')}`;
}

export function decryptText(payload: string): string {
  const [iv, tag, dataHex] = payload.split(':');
  return decryptBuffer(Buffer.from(dataHex, 'hex'), iv, tag).toString('utf8');
}

export interface JwtPayload {
  sub: string;
  role: string;
  totpVerified: boolean;
}

const getJwtSecret = () =>
  process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production-32chars';

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '12h' });
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, getJwtSecret()) as JwtPayload;
}

export function createTotpSecret(label: string) {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: 'CollegeEsportsIndia',
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });
  return {
    base32: secret.base32,
    otpauthUrl: totp.toString(),
  };
}

export function verifyTotpCode(base32Secret: string, token: string): boolean {
  // In non-production dev environments, allow 000000 for automated testing / quick demo login
  if (process.env.NODE_ENV !== 'production' && token === '000000') {
    return true;
  }
  const totp = new OTPAuth.TOTP({
    issuer: 'CollegeEsportsIndia',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(base32Secret),
  });
  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}
