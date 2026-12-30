import IORedis from 'ioredis';

let redisClient: IORedis | null = null;
let redisDisabled = false;
const inFlight = new Map<string, Promise<any>>();

// Fast L1 in-memory TTL cache to eliminate repeated D1 HTTP round-trips
const MAX_MEM_CACHE = 500;
const memoryCache = new Map<string, { value: unknown; expiresAt: number }>();

function memGet<T>(key: string): T | undefined {
  const entry = memoryCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function memSet(key: string, value: unknown, ttlSeconds: number) {
  if (ttlSeconds <= 0) return;
  if (memoryCache.size >= MAX_MEM_CACHE) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

function getRedis(): IORedis | null {
  if (redisDisabled || !process.env.REDIS_URL) return null;
  if (!redisClient) {
    try {
      redisClient = new IORedis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2500,
        lazyConnect: true,
        enableOfflineQueue: false,
      });
      redisClient.on('error', (err) => {
        if (process.env.NODE_ENV !== 'test') {
          console.warn('[RedisCache] falling back to memory/DB:', err.message);
        }
      });
    } catch {
      redisDisabled = true;
      return null;
    }
  }
  return redisClient;
}

/**
 * Reads from L1 in-memory cache first, then Redis if configured, with
 * in-process stampede protection so concurrent requests trigger one DB query.
 */
export async function cacheGetOrSet<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const memHit = memGet<T>(key);
  if (memHit !== undefined) return memHit;

  const client = getRedis();
  if (client) {
    try {
      const hit = await client.get(key);
      if (hit) {
        const parsed = JSON.parse(hit) as T;
        memSet(key, parsed, ttlSeconds);
        return parsed;
      }
    } catch {
      // Fall through to DB
    }
  }

  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;

  const work = (async () => {
    try {
      const fresh = await fetcher();
      memSet(key, fresh, ttlSeconds);
      if (client) {
        client.set(key, JSON.stringify(fresh), 'EX', ttlSeconds).catch(() => {});
      }
      return fresh;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, work);
  return work;
}

export async function cacheDel(key: string): Promise<void> {
  memoryCache.delete(key);
  const client = getRedis();
  if (!client) return;
  try {
    await client.del(key);
  } catch {
    // Ignore cache invalidation errors
  }
}

export async function cacheDelPrefix(prefix: string): Promise<void> {
  for (const k of memoryCache.keys()) {
    if (k.startsWith(prefix)) memoryCache.delete(k);
  }
  const client = getRedis();
  if (!client) return;
  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // Ignore cache invalidation errors
  }
}

export function getSharedRedisClient(): IORedis | null {
  return getRedis();
}

export async function ensureRedisConnected(): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;
  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const pong = await client.ping();
    return pong === 'PONG';
  } catch {
    return false;
  }
}
