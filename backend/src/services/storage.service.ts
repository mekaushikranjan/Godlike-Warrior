import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { decryptBuffer, encryptBuffer } from '../lib/crypto';

const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), '.encrypted-storage');

let cachedClient: S3Client | null = null;
let cachedSignature = '';

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID || '';
  const endpointFromEnv = process.env.S3_ENDPOINT || process.env.R2_ENDPOINT || '';
  const resolvedEndpoint = (
    endpointFromEnv || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')
  ).replace(/\/$/, '');

  return {
    provider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
    bucket: process.env.S3_BUCKET || process.env.R2_BUCKET || '',
    region: process.env.S3_REGION || 'auto',
    endpoint: resolvedEndpoint,
    accessKeyId: process.env.R2_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY || '',
    publicUrl: (process.env.R2_PUBLIC_URL || '').replace(/\/$/, ''),
  };
}

function isRemoteProvider(provider: string): boolean {
  return provider === 'r2' || provider === 's3';
}

function getS3Client(): { client: S3Client; bucket: string; publicUrl: string } {
  const cfg = getR2Config();
  if (!cfg.endpoint || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) {
    throw new Error(
      'Cloudflare R2 credentials (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) are missing in backend/.env.'
    );
  }
  const sig = `${cfg.endpoint}|${cfg.region}|${cfg.accessKeyId}|${cfg.bucket}`;
  if (!cachedClient || cachedSignature !== sig) {
    cachedClient = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedSignature = sig;
  }
  return { client: cachedClient, bucket: cfg.bucket, publicUrl: cfg.publicUrl };
}

async function streamToBuffer(body: any): Promise<Buffer> {
  if (!body) throw new Error('Empty R2 response body');
  if (Buffer.isBuffer(body)) return body;
  if (typeof body.transformToByteArray === 'function') {
    return Buffer.from(await body.transformToByteArray());
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * Encrypts sensitive identity/legal files using AES-256-GCM before persisting
 * either to private Cloudflare R2 (`encrypted-docs/...`) or local storage.
 */
export async function saveEncryptedFile(buffer: Buffer, prefix: string, ext: string) {
  const { encrypted, iv, tag } = encryptBuffer(buffer);
  const cfg = getR2Config();
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '-');
  const fileName = `${safePrefix}-${Date.now()}-${crypto.randomUUID()}${ext}.enc`;

  if (isRemoteProvider(cfg.provider)) {
    // Allow test suite to run locally when R2 secrets aren't injected into CI/test env
    if (process.env.NODE_ENV === 'test' && (!cfg.accessKeyId || !cfg.secretAccessKey)) {
      await fs.mkdir(LOCAL_STORAGE_ROOT, { recursive: true });
      await fs.writeFile(path.join(LOCAL_STORAGE_ROOT, fileName), encrypted);
      return { storageKey: fileName, encryptionIv: iv, encryptionTag: tag };
    }

    const { client, bucket } = getS3Client();
    const storageKey = `encrypted-docs/${fileName}`;
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: encrypted,
        ContentType: 'application/octet-stream',
        Metadata: { encrypted: 'aes-256-gcm' },
      })
    );
    return { storageKey, encryptionIv: iv, encryptionTag: tag };
  }

  await fs.mkdir(LOCAL_STORAGE_ROOT, { recursive: true });
  await fs.writeFile(path.join(LOCAL_STORAGE_ROOT, fileName), encrypted);
  return { storageKey: fileName, encryptionIv: iv, encryptionTag: tag };
}

/**
 * Reads an AES-256-GCM encrypted document from Cloudflare R2 (or local storage)
 * and decrypts it server-side after authorization and audit logging.
 */
export async function readEncryptedFile(
  storageKey: string,
  iv: string,
  tag: string
): Promise<Buffer> {
  const cfg = getR2Config();

  if (
    isRemoteProvider(cfg.provider) &&
    storageKey.startsWith('encrypted-docs/') &&
    cfg.accessKeyId &&
    cfg.secretAccessKey
  ) {
    const { client, bucket } = getS3Client();
    const out = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      })
    );
    const encrypted = await streamToBuffer(out.Body);
    return decryptBuffer(encrypted, iv, tag);
  }

  const safeKey = path.basename(storageKey);
  const encrypted = await fs.readFile(path.join(LOCAL_STORAGE_ROOT, safeKey));
  return decryptBuffer(encrypted, iv, tag);
}

/**
 * Uploads public unencrypted media (avatars, team logos, banners, screenshots)
 * to Cloudflare R2 and returns its public R2_PUBLIC_URL.
 */
export async function savePublicMedia(params: {
  buffer: Buffer;
  folder: string;
  originalFilename: string;
  mimeType: string;
}): Promise<{ key: string; url: string }> {
  const cfg = getR2Config();
  if (!cfg.publicUrl) {
    throw new Error('R2_PUBLIC_URL is not configured in backend/.env.');
  }
  const { client, bucket, publicUrl } = getS3Client();
  const safeFolder = params.folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
  const extMatch = path.extname(params.originalFilename).toLowerCase();
  const ext = extMatch && /^[.a-z0-9]+$/.test(extMatch) ? extMatch : '.bin';
  const key = `media/${safeFolder}/${Date.now()}-${crypto.randomUUID()}${ext}`;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: params.buffer,
      ContentType: params.mimeType || 'application/octet-stream',
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return {
    key,
    url: `${publicUrl}/${key}`,
  };
}

export async function uploadPublicAssetAtKey(
  buffer: Buffer,
  key: string,
  contentType: string
): Promise<{ key: string; url: string }> {
  const { client, bucket, publicUrl } = getS3Client();
  if (!publicUrl) {
    throw new Error('R2_PUBLIC_URL is not configured in backend/.env.');
  }
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );
  return { key, url: `${publicUrl}/${key}` };
}

export async function deleteStoredObject(storageKey: string): Promise<void> {
  const cfg = getR2Config();
  if (
    isRemoteProvider(cfg.provider) &&
    (storageKey.startsWith('encrypted-docs/') || storageKey.startsWith('media/')) &&
    cfg.accessKeyId &&
    cfg.secretAccessKey
  ) {
    const { client, bucket } = getS3Client();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey }));
    return;
  }
  const safeKey = path.basename(storageKey);
  await fs.unlink(path.join(LOCAL_STORAGE_ROOT, safeKey)).catch(() => {});
}
