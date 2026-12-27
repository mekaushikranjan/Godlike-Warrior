import React from 'react';
import { Card } from '@/components/ui/primitives';

export default function WebhookDocsPage() {
  const verifyExample = `import crypto from 'crypto';

export function verifyGodLikeSignature(
  secret: string,
  timestampHeader: string,
  rawBody: string,
  signatureHeader: string,
  toleranceSec = 300
): boolean {
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > toleranceSec) {
    return false;
  }
  const expected = 'v1=' + crypto
    .createHmac('sha256', secret)
    .update(\`\${ts}.\${rawBody}\`, 'utf8')
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}`;

  const samplePayload = `{
  "id": "evt_cm5abc123",
  "type": "match.result_verified",
  "version": 1,
  "occurredAt": "2026-12-27T12:00:00.000Z",
  "source": "godlike-warriors",
  "correlationId": "req_987",
  "entityType": "Match",
  "entityId": "match_123",
  "data": {
    "tournamentId": "tour_456",
    "matchId": "match_123",
    "teamAScore": 13,
    "teamBScore": 8,
    "winnerTeamId": "team_789"
  }
}`;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-12 pb-20">
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-widest text-[#c6a15b]">
          Developer Integration Contract (v1)
        </div>
        <h1 className="font-display text-4xl font-black uppercase">
          GodLike Warriors Webhooks
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Receive signed, real-time HTTPS notifications when tournaments, groups, brackets, and verified match results update.
        </p>
      </div>

      <Card className="space-y-3 p-6">
        <h2 className="font-display text-xl font-black uppercase">1. Request Headers &amp; Signing</h2>
        <p className="text-xs text-neutral-600 dark:text-neutral-300">
          Every outgoing webhook includes: <code>X-GodLike-Event</code>, <code>X-GodLike-Event-Id</code>,{' '}
          <code>X-GodLike-Delivery-Id</code>, <code>X-GodLike-Timestamp</code>, and{' '}
          <code>X-GodLike-Signature</code> (HMAC-SHA256 of <code>{'{timestamp}.{rawBody}'}</code>).
        </p>
        <pre className="overflow-x-auto rounded-xl bg-neutral-950 p-4 font-mono text-xs text-neutral-100">
          {verifyExample}
        </pre>
      </Card>

      <Card className="space-y-3 p-6">
        <h2 className="font-display text-xl font-black uppercase">2. Sample Payload</h2>
        <pre className="overflow-x-auto rounded-xl bg-neutral-950 p-4 font-mono text-xs text-emerald-300">
          {samplePayload}
        </pre>
      </Card>

      <Card className="space-y-2 p-6 text-xs text-neutral-600 dark:text-neutral-300">
        <h2 className="font-display text-xl font-black uppercase text-neutral-950 dark:text-white">
          3. Retries, Idempotency &amp; Security
        </h2>
        <p>• Deduplicate deliveries using <code>X-GodLike-Delivery-Id</code> or <code>payload.id</code>.</p>
        <p>• Respond with HTTP 2xx within 8 seconds. Retries use exponential backoff with jitter: 30s → 2m → 10m → 30m → 2h.</p>
        <p>• Production destinations must use HTTPS and resolve to public IP addresses (SSRF protection blocks loopback/private/metadata IPs).</p>
      </Card>
    </div>
  );
}
