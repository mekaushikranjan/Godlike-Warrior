import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { getSharedRedisClient } from '../lib/cache';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

// Local bounded fallback when REDIS_URL is not configured
const localIdempotencyStore = new Map<string, { status: number; body: any; expiresAt: number }>();

export function attachRequestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && incoming.trim().length > 0
      ? incoming.trim().slice(0, 64)
      : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Prevents duplicate writes on retries / double-clicks when an Idempotency-Key header is sent.
 */
export async function idempotencyMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) {
    return next();
  }
  const rawKey = req.headers['idempotency-key'];
  if (typeof rawKey !== 'string' || !rawKey.trim()) {
    return next();
  }

  const actor = req.user?.id || req.ip || 'anon';
  const cacheKey = `idem:${actor}:${req.method}:${req.originalUrl}:${rawKey.trim().slice(0, 128)}`;
  const redis = getSharedRedisClient();

  if (redis) {
    try {
      const hit = await redis.get(cacheKey);
      if (hit) {
        const parsed = JSON.parse(hit);
        return res.status(parsed.status).json(parsed.body);
      }
    } catch {
      // Fallback to local store
    }
  } else {
    const localHit = localIdempotencyStore.get(cacheKey);
    if (localHit && localHit.expiresAt > Date.now()) {
      return res.status(localHit.status).json(localHit.body);
    }
  }

  const origJson = res.json.bind(res);
  res.json = ((body: any) => {
    if (res.statusCode < 500) {
      const record = { status: res.statusCode, body, expiresAt: Date.now() + 10 * 60 * 1000 };
      if (redis) {
        redis.set(cacheKey, JSON.stringify(record), 'EX', 600).catch(() => {});
      } else {
        if (localIdempotencyStore.size > 1000) {
          localIdempotencyStore.clear();
        }
        localIdempotencyStore.set(cacheKey, record);
      }
    }
    return origJson(body);
  }) as any;

  return next();
}
