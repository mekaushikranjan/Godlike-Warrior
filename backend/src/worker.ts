import http from 'node:http';
// @ts-ignore - cloudflare:node is provided by the Cloudflare Workers runtime
import { handleAsNodeRequest } from 'cloudflare:node';
import type { D1Database } from '@cloudflare/workers-types';
import { bindD1Database } from './lib/prisma';

interface WorkerEnv {
  DB: D1Database;
  [key: string]: unknown;
}

let serverPromise: Promise<void> | null = null;
let envSynced = false;

async function ensureInitialized(env: WorkerEnv) {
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

  if (!serverPromise) {
    serverPromise = (async () => {
      const { createApp } = await import('./app');
      const app = createApp();
      const server = http.createServer(app);
      server.listen(4000);
    })();
  }
  await serverPromise;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    await ensureInitialized(env);
    return handleAsNodeRequest(4000, request);
  },
};
