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

function getAllowedCorsOrigin(request: Request, env: WorkerEnv): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const raw = (typeof env.FRONTEND_URL === 'string' ? env.FRONTEND_URL : process.env.FRONTEND_URL) || '';
  const allowed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return origin;
  return allowed.includes(origin) ? origin : null;
}

function buildCorsHeaders(request: Request, env: WorkerEnv): Headers {
  const headers = new Headers();
  const allowedOrigin = getAllowedCorsOrigin(request, env);
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Vary', 'Origin');
  }
  return headers;
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: unknown): Promise<Response> {
    if (request.method === 'OPTIONS') {
      const headers = buildCorsHeaders(request, env);
      headers.set('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE');
      const reqHeaders = request.headers.get('Access-Control-Request-Headers');
      if (reqHeaders) {
        headers.set('Access-Control-Allow-Headers', reqHeaders);
      }
      headers.set('Access-Control-Max-Age', '86400');
      return new Response(null, { status: 204, headers });
    }

    try {
      const handler = await getHandler(env);
      const response = await handler.fetch(request, env, ctx);
      if (response.status >= 500 && !response.headers.has('Access-Control-Allow-Origin')) {
        const corsHeaders = buildCorsHeaders(request, env);
        const merged = new Headers(response.headers);
        corsHeaders.forEach((value, key) => merged.set(key, value));
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: merged,
        });
      }
      return response;
    } catch (err) {
      console.error('[Worker Fetch Error]', err);
      const headers = buildCorsHeaders(request, env);
      headers.set('Content-Type', 'application/json');
      return new Response(
        JSON.stringify({
          error: 'Internal server error',
          code: 'WORKER_ERROR',
          retryable: true,
        }),
        { status: 500, headers }
      );
    }
  },
};
