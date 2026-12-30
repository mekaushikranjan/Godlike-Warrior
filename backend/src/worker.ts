import http from 'node:http';
// @ts-ignore - cloudflare:node is provided by the Cloudflare Workers runtime
import { httpServerHandler } from 'cloudflare:node';
import type { D1Database } from '@cloudflare/workers-types';
import { bindD1Database } from './lib/prisma';

interface WorkerEnv {
  DB: D1Database;
  [key: string]: unknown;
}

let handlerPromise: Promise<{ fetch: (req: Request, env?: unknown, ctx?: unknown) => Promise<Response> }> | null = null;
let envSynced = false;

async function getHandler(env: WorkerEnv) {
  if (!envSynced) {
    for (const [key, value] of Object.entries(env)) {
      if (typeof value === 'string' && !process.env[key]) {
        process.env[key] = value;
      }
    }
    envSynced = true;
  }

  if (env.DB) {
    bindD1Database(env.DB);
  }

  if (!handlerPromise) {
    handlerPromise = (async () => {
      const { createApp } = await import('./app');
      const app = createApp();
      const server = http.createServer(app);
      return httpServerHandler(server);
    })();
  }
  return handlerPromise;
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: unknown): Promise<Response> {
    const handler = await getHandler(env);
    return handler.fetch(request, env, ctx);
  },
};
