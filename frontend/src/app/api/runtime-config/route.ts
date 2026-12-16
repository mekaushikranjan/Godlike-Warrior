import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    wsUrl: process.env.BACKEND_WS_URL ?? '',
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
  });
}
