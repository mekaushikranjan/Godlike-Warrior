import dns from 'dns/promises';
import net from 'net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  '169.254.169.254',
  '0.0.0.0',
  '::1',
]);

export function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
    if (lower.startsWith('fe80:')) return true; // link-local fe80::/10
    if (lower.startsWith('::ffff:')) {
      const mappedV4 = lower.slice(7);
      if (net.isIPv4(mappedV4)) return isPrivateOrReservedIp(mappedV4);
    }
    return false;
  }

  return true;
}

/**
 * Validates destination URL against SSRF attacks:
 * - Enforces HTTPS in production
 * - Rejects localhost, private IPv4/IPv6, loopback, link-local, and metadata endpoints
 * - Resolves DNS and checks all returned IPs to block DNS rebinding to internal networks
 */
export async function validateWebhookDestinationUrl(
  rawUrl: string,
  options?: { skipDnsLookup?: boolean }
): Promise<{ valid: boolean; url?: URL; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { valid: false, error: 'Invalid destination URL' };
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Webhook destinations must use HTTPS in production' };
  }
  if (!isProd && parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTP/HTTPS webhook destinations are allowed' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Credentials in webhook URL are not allowed' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { valid: false, error: 'Destination hostname is blocked (internal or loopback)' };
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      return { valid: false, error: 'Private or reserved IP destinations are blocked' };
    }
    return { valid: true, url: parsed };
  }

  if (!options?.skipDnsLookup) {
    try {
      const records = await dns.lookup(hostname, { all: true });
      if (!records || records.length === 0) {
        return { valid: false, error: 'Could not resolve webhook destination hostname' };
      }
      for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
          return { valid: false, error: 'Destination resolves to a blocked internal IP address' };
        }
      }
    } catch {
      return { valid: false, error: 'DNS lookup failed for webhook destination' };
    }
  }

  return { valid: true, url: parsed };
}
