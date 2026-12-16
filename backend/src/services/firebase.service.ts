import jwt from 'jsonwebtoken';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name?: string;
  provider: string;
  emailVerified: boolean;
}

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Google Firebase public certificates');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSeconds * 1000;
  return cachedCerts;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error('FIREBASE_PROJECT_ID is not configured on backend');
  }

  const decodedComplete = jwt.decode(idToken, { complete: true });
  const kid = decodedComplete?.header?.kid;
  if (!kid) {
    throw new Error('Invalid Firebase ID token header');
  }

  const certs = await getFirebasePublicCerts();
  let pem = certs[kid];
  if (!pem) {
    certsExpiresAt = 0;
    const refreshed = await getFirebasePublicCerts();
    pem = refreshed[kid];
  }
  if (!pem) {
    throw new Error('Unknown Firebase signing key ID');
  }

  const payload = jwt.verify(idToken, pem, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  }) as jwt.JwtPayload & {
    email?: string;
    email_verified?: boolean;
    name?: string;
    firebase?: { sign_in_provider?: string };
  };

  if (!payload.sub || !payload.email) {
    throw new Error('Firebase token missing subject or email');
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name,
    provider: payload.firebase?.sign_in_provider || 'firebase',
    emailVerified: Boolean(payload.email_verified),
  };
}
