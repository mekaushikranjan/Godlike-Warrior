export const API_BASE =
  typeof window !== 'undefined'
    ? process.env.NEXT_PUBLIC_API_URL || '/api/v1'
    : (process.env.BACKEND_API_URL ?? '');

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
}

export interface RuntimeConfig {
  wsUrl: string;
  turnstileSiteKey: string;
  neonAuthBaseUrl: string;
  r2PublicUrl: string;
  firebase: FirebaseClientConfig;
}

export async function getRuntimeConfig(): Promise<RuntimeConfig> {
  if (typeof window === 'undefined') {
    const rawWs = (process.env.BACKEND_WS_URL ?? '').trim();
    let wsUrl = rawWs;
    if (rawWs) {
      try {
        if (new URL(rawWs).hostname.toLowerCase().endsWith('.vercel.app')) {
          wsUrl = '';
        }
      } catch {
        wsUrl = '';
      }
    }
    return {
      wsUrl,
      turnstileSiteKey: process.env.TURNSTILE_SITE_KEY ?? '',
      neonAuthBaseUrl: process.env.NEON_AUTH_BASE_URL ?? '',
      r2PublicUrl: process.env.R2_PUBLIC_URL ?? '',
      firebase: {
        apiKey: process.env.FIREBASE_API_KEY ?? '',
        authDomain: process.env.FIREBASE_AUTH_DOMAIN ?? '',
        projectId: process.env.FIREBASE_PROJECT_ID ?? '',
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET ?? '',
        messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID ?? '',
        appId: process.env.FIREBASE_APP_ID ?? '',
        measurementId: process.env.FIREBASE_MEASUREMENT_ID ?? '',
      },
    };
  }
  const res = await fetch('/api/runtime-config', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load runtime configuration');
  }
  return res.json();
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('gw_access_token');
}

export function setStoredToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) localStorage.setItem('gw_access_token', token);
  else localStorage.removeItem('gw_access_token');
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function formatApiError(data: any, status: number): string {
  if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  if (data?.error && typeof data.error === 'object') {
    const parts: string[] = [];
    if (Array.isArray(data.error.formErrors)) {
      parts.push(...data.error.formErrors.filter(Boolean));
    }
    if (data.error.fieldErrors && typeof data.error.fieldErrors === 'object') {
      for (const [field, msgs] of Object.entries(data.error.fieldErrors)) {
        if (Array.isArray(msgs) && msgs.length > 0) {
          const niceField = field
            .replace(/([A-Z])/g, ' $1')
            .replace(/^./, (c) => c.toUpperCase())
            .trim();
          parts.push(`${niceField}: ${msgs[0]}`);
        }
      }
    }
    if (parts.length > 0) return parts.slice(0, 3).join(' • ');
  }
  return data?.message || `Request failed (${status})`;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  if (!API_BASE) {
    throw new Error('BACKEND_API_URL is not configured in environment.');
  }
  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  if (['POST', 'PUT', 'PATCH'].includes(method) && !headers.has('Idempotency-Key') && typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    headers.set('Idempotency-Key', crypto.randomUUID());
  }

  const maxAttempts = method === 'GET' ? 2 : 1;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        cache: 'no-store',
      });

      if (!res.ok) {
        if (method === 'GET' && attempt < maxAttempts && [502, 503, 504].includes(res.status)) {
          await new Promise((r) => setTimeout(r, 350 * attempt));
          continue;
        }
        const data = await res.json().catch(() => ({}));
        throw new ApiError(formatApiError(data, res.status), res.status, data.code);
      }

      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if (err instanceof ApiError || attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }
  }
  throw lastError;
}

export async function downloadBlob(path: string, filename: string, body?: any) {
  if (!API_BASE) {
    throw new Error('BACKEND_API_URL is not configured in environment.');
  }
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error('Download failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
