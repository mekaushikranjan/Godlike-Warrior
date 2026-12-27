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
const localIdempotencyStore = new Map<
  string,
  { inProgress?: boolean; status?: number; body?: any; expiresAt: number }
>();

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
 * Prevents duplicate writes on retries / concurrent double-clicks when Idempotency-Key is sent.
 * Uses atomic Redis SET NX reservation before executing the handler.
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

  let reservedInRedis = false;

  if (redis) {
    try {
      const reserved = await redis.set(
        cacheKey,
        JSON.stringify({ inProgress: true }),
        'EX',
        30,
        'NX'
      );
      if (reserved === 'OK') {
        reservedInRedis = true;
      } else {
        const hit = await redis.get(cacheKey);
        if (hit) {
          const parsed = JSON.parse(hit);
          if (parsed.inProgress) {
            return res.status(409).json({
              error: 'Request with this Idempotency-Key is already in progress.',
            });
          }
          return res.status(parsed.status).json(parsed.body);
        }
      }
    } catch {
      // Fallback to local store if Redis is unreachable
    }
  }

  if (!reservedInRedis) {
    const now = Date.now();
    const localHit = localIdempotencyStore.get(cacheKey);
    if (localHit && localHit.expiresAt > now) {
      if (localHit.inProgress) {
        return res.status(409).json({
          error: 'Request with this Idempotency-Key is already in progress.',
        });
      }
      return res.status(localHit.status!).json(localHit.body);
    }
    if (localIdempotencyStore.size > 1000) {
      localIdempotencyStore.clear();
    }
    localIdempotencyStore.set(cacheKey, {
      inProgress: true,
      expiresAt: now + 30 * 1000,
    });
  }

  const releaseOnError = () => {
    if (reservedInRedis && redis) {
      redis.del(cacheKey).catch(() => {});
    } else {
      localIdempotencyStore.delete(cacheKey);
    }
  };

  res.on('close', () => {
    if (!res.writableEnded) releaseOnError();
  });

  const origJson = res.json.bind(res);
  res.json = ((body: any) => {
    if (res.statusCode < 500) {
      const record = { status: res.statusCode, body, expiresAt: Date.now() + 10 * 60 * 1000 };
      if (reservedInRedis && redis) {
        redis.set(cacheKey, JSON.stringify(record), 'EX', 600).catch(() => {});
      } else {
        localIdempotencyStore.set(cacheKey, record);
      }
    } else {
      releaseOnError();
    }
    return origJson(body);
  }) as any;

  return next();
}
