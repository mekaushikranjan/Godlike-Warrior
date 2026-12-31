import { PrismaClient } from '@prisma/client';
import { PrismaD1 } from '@prisma/adapter-d1';
import type { D1Database } from '@cloudflare/workers-types';

function createPrismaClient(): PrismaClient {
  const d1Token = process.env.CLOUDFLARE_D1_TOKEN || process.env.CLOUDFLARE_API_TOKEN;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID;
  const databaseId =
    process.env.CLOUDFLARE_DATABASE_ID ||
    process.env.CLOUDFLARE_D1_DATABASE_ID ||
    'ac1df7cb-d58e-4be5-921c-3f2e7397827f';

  const log = process.env.NODE_ENV === 'development' ? (['warn', 'error'] as const) : (['error'] as const);

  if (d1Token && accountId && databaseId) {
    const adapter = new PrismaD1({
      CLOUDFLARE_D1_TOKEN: d1Token,
      CLOUDFLARE_ACCOUNT_ID: accountId,
      CLOUDFLARE_DATABASE_ID: databaseId,
    });
    return new PrismaClient({ adapter, log: [...log] });
  }

  return new PrismaClient({
    datasources: {
      db: {
        url: process.env.SQLITE_DATABASE_URL || 'file:./prisma/dev.db',
      },
    },
    log: [...log],
  });
}

export function createPrismaForD1(db: D1Database): PrismaClient {
  const adapter = new PrismaD1(db);
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as {
  __gwPrisma?: PrismaClient;
  __gwD1Bound?: boolean;
};

export function bindD1Database(db: D1Database) {
  if (globalForPrisma.__gwD1Bound && globalForPrisma.__gwPrisma) return;
  globalForPrisma.__gwPrisma = createPrismaForD1(db);
  globalForPrisma.__gwD1Bound = true;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    if (!globalForPrisma.__gwPrisma) {
      globalForPrisma.__gwPrisma = createPrismaClient();
    }
    const client = globalForPrisma.__gwPrisma as any;
    if (prop === '$transaction') {
      return (arg: unknown, ...rest: unknown[]) => {
        if (typeof arg === 'function') {
          return (arg as (tx: PrismaClient) => Promise<unknown>)(client);
        }
        return client.$transaction(arg, ...rest);
      };
    }
    const val = Reflect.get(client, prop, receiver);
    return typeof val === 'function' ? val.bind(client) : val;
  },
});
