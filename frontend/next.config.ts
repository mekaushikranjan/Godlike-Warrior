import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const backendApiUrl = process.env.BACKEND_API_URL?.replace(/\/$/, '');
const r2PublicUrl = process.env.R2_PUBLIC_URL?.replace(/\/$/, '');

const remotePatterns: Array<{ protocol: 'https' | 'http'; hostname: string; pathname: string }> = [];
if (r2PublicUrl) {
  try {
    const parsed = new URL(r2PublicUrl);
    remotePatterns.push({
      protocol: parsed.protocol.replace(':', '') as 'https' | 'http',
      hostname: parsed.hostname,
      pathname: '/**',
    });
  } catch {
    // Ignore malformed R2_PUBLIC_URL
  }
}

export default function nextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    ...(remotePatterns.length > 0 ? { images: { remotePatterns } } : {}),
    async headers() {
      return [
        {
          source: '/:path*',
          headers: [
            { key: 'X-Frame-Options', value: 'DENY' },
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
            { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          ],
        },
      ];
    },
    async redirects() {
      if (!r2PublicUrl) return [];
      return [
        {
          source: '/images/:path*',
          destination: `${r2PublicUrl}/images/:path*`,
          permanent: false,
        },
      ];
    },
    async rewrites() {
      if (!backendApiUrl) return [];
      return [
        {
          source: '/api/v1/:path*',
          destination: `${backendApiUrl}/:path*`,
        },
      ];
    },
  };
}
