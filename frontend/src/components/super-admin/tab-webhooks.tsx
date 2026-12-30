'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, Input, Select, statusTone } from '@/components/ui/primitives';
import { Skeleton } from '@/components/ui/skeleton';

export function WebhooksTab({
  onNotify,
}: {
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [analytics, setAnalytics] = useState<any>(null);
  const [endpoints, setEndpoints] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [categories, setCategories] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [revealedSecret, setRevealedSecret] = useState<{ name: string; secret: string } | null>(null);

  const [form, setForm] = useState({
    name: '',
    description: '',
    url: '',
    scope: 'GLOBAL',
    events: ['match.result_verified', 'tournament.completed'] as string[],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [anRes, epRes, evRes, delRes] = await Promise.all([
        apiFetch<any>('/admin/webhooks/analytics').catch(() => null),
        apiFetch<{ endpoints: any[] }>('/admin/webhooks'),
        apiFetch<{ categories: Record<string, any[]> }>('/admin/webhooks/events'),
        apiFetch<{ deliveries: any[] }>(
          `/admin/webhook-deliveries${statusFilter ? `?status=${statusFilter}` : ''}`
        ),
      ]);
      setAnalytics(anRes);
      setEndpoints(epRes.endpoints || []);
      setCategories(evRes.categories || {});
      setDeliveries(delRes.deliveries || []);
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onNotify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function toggleEvent(evType: string) {
    setForm((prev) => ({
      ...prev,
      events: prev.events.includes(evType)
        ? prev.events.filter((e) => e !== evType)
        : [...prev.events, evType],
    }));
  }

  function toggleCategory(catEvents: any[]) {
    const types = catEvents.map((e) => e.type);
    const allSelected = types.every((t) => form.events.includes(t));
    setForm((prev) => ({
      ...prev,
      events: allSelected
        ? prev.events.filter((t) => !types.includes(t))
        : Array.from(new Set([...prev.events, ...types])),
    }));
  }

  async function createEndpoint(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      const res = await apiFetch<{ endpoint: any; signingSecret: string }>('/admin/webhooks', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setRevealedSecret({ name: res.endpoint.name, secret: res.signingSecret });
      setForm({
        name: '',
        description: '',
        url: '',
        scope: 'GLOBAL',
        events: ['match.result_verified', 'tournament.completed'],
      });
      onNotify('Webhook endpoint created. Copy the signing secret now — it will not be shown again.');
      await loadAll();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function rotateSecret(id: string, name: string) {
    onNotify(null, null);
    try {
      const res = await apiFetch<{ signingSecret: string }>(`/admin/webhooks/${id}/rotate-secret`, {
        method: 'POST',
      });
      setRevealedSecret({ name, secret: res.signingSecret });
      onNotify('Signing secret rotated.');
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function toggleActive(ep: any) {
    onNotify(null, null);
    try {
      await apiFetch(`/admin/webhooks/${ep.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !ep.isActive }),
      });
      onNotify(`Endpoint ${!ep.isActive ? 'enabled' : 'disabled'}.`);
      await loadAll();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function testEndpoint(id: string) {
    onNotify(null, null);
    try {
      const res = await apiFetch<{ delivery: any }>(`/admin/webhooks/${id}/test`, {
        method: 'POST',
      });
      const d = res.delivery;
      onNotify(
        `Test delivery ${d?.status} (HTTP ${d?.responseCode ?? '—'} in ${d?.latencyMs ?? 0}ms).`
      );
      await loadAll();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function deleteEndpoint(id: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/admin/webhooks/${id}`, { method: 'DELETE' });
      onNotify('Webhook endpoint deleted.');
      await loadAll();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function retryDelivery(id: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/admin/webhook-deliveries/${id}/retry`, { method: 'POST' });
      onNotify('Delivery queued for retry.');
      await loadAll();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  if (loading && endpoints.length === 0 && !analytics) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Analytics & Health Overview */}
      {analytics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <div className="text-[11px] font-bold uppercase text-neutral-500">Active Endpoints</div>
            <div className="mt-1 font-display text-2xl font-black text-[#c6a15b]">
              {analytics.webhooks.activeEndpoints} / {analytics.webhooks.totalEndpoints}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] font-bold uppercase text-neutral-500">Delivery Success Rate</div>
            <div className="mt-1 font-display text-2xl font-black text-emerald-500">
              {analytics.webhooks.successRate}%
            </div>
            <div className="text-[11px] text-neutral-500">
              {analytics.webhooks.deliveredCount} ok • {analytics.webhooks.failedCount} failed
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] font-bold uppercase text-neutral-500">Avg Latency</div>
            <div className="mt-1 font-display text-2xl font-black">
              {analytics.webhooks.averageLatencyMs} ms
            </div>
            <div className="text-[11px] text-neutral-500">
              Pending: {analytics.webhooks.pendingCount}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] font-bold uppercase text-neutral-500">Outbox &amp; Realtime</div>
            <div className="mt-1 flex items-center gap-2 text-xs font-bold">
              <Activity className="h-4 w-4 text-[#c6a15b]" />
              <span>{analytics.sockets?.activeConnections ?? 0} live sockets</span>
            </div>
            <div className="mt-1 text-[11px] text-neutral-500">
              Outbox: {analytics.outbox?.pending ?? 0} pending • {analytics.outbox?.failed ?? 0} failed
            </div>
          </Card>
        </div>
      )}

      {/* One-time Secret Reveal Banner */}
      {revealedSecret && (
        <Card className="border-emerald-500/40 bg-emerald-500/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-500">
                <KeyRound className="h-4 w-4" />
                Signing Secret for {revealedSecret.name} (Shown Once)
              </div>
              <code className="block break-all rounded bg-black/80 px-3 py-2 font-mono text-xs text-emerald-300">
                {revealedSecret.secret}
              </code>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigator.clipboard?.writeText(revealedSecret.secret)}
            >
              <Copy className="h-3.5 w-3.5" /> Copy Secret
            </Button>
          </div>
        </Card>
      )}

      {/* Register Endpoint Form */}
      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Webhook className="h-5 w-5 text-[#c6a15b]" />
            <h2 className="font-display text-xl font-black uppercase">Register Webhook / Discord Endpoint</h2>
          </div>
          <Link href="/docs/webhooks" className="text-xs font-bold text-[#c6a15b] hover:underline">
            Developer Docs &amp; HMAC Guide →
          </Link>
        </div>

        <form onSubmit={createEndpoint} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              required
              placeholder="Endpoint Name (e.g. Discord Finals)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              required
              type="url"
              placeholder="https://example.com/webhooks/godlike"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              className="lg:col-span-2"
            />
            <Select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
              <option value="GLOBAL">Global Webhook (HMAC)</option>
              <option value="DISCORD">Discord Rich Embeds</option>
            </Select>
          </div>
          <Input
            placeholder="Description (optional)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Subscribed Events ({form.events.length} selected)
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(categories).map(([cat, catEvents]) => (
                <div key={cat} className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => toggleCategory(catEvents)}
                    className="mb-2 text-xs font-black uppercase text-[#c6a15b] hover:underline"
                  >
                    {cat} (Toggle All)
                  </button>
                  <div className="space-y-1">
                    {catEvents.map((ev) => (
                      <label key={ev.type} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={form.events.includes(ev.type)}
                          onChange={() => toggleEvent(ev.type)}
                        />
                        <span className="font-mono text-[11px]">{ev.type}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Button type="submit" className="gold-gradient font-bold text-black">
            <Plus className="h-4 w-4" /> Create Endpoint
          </Button>
        </form>
      </Card>

      {/* Endpoints List */}
      <Card className="space-y-4 p-6">
        <h2 className="font-display text-xl font-black uppercase">
          Configured Endpoints ({endpoints.length})
        </h2>
        {loading ? (
          <div className="text-xs text-neutral-500">Loading endpoints...</div>
        ) : endpoints.length === 0 ? (
          <div className="text-xs text-neutral-500">No webhook endpoints registered yet.</div>
        ) : (
          <div className="space-y-3">
            {endpoints.map((ep) => (
              <div
                key={ep.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{ep.name}</span>
                    <Badge tone="gold">{ep.scope}</Badge>
                    <Badge tone={ep.isActive ? 'success' : 'neutral'}>
                      {ep.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                  <div className="truncate font-mono text-xs text-neutral-500">{ep.url}</div>
                  <div className="text-[11px] text-neutral-500">
                    {ep.events?.length ?? 0} events • {ep.deliveryCount ?? 0} deliveries
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => testEndpoint(ep.id)}>
                    <Send className="h-3.5 w-3.5" /> Test
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => rotateSecret(ep.id, ep.name)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Rotate Secret
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => toggleActive(ep)}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> {ep.isActive ? 'Disable' : 'Enable'}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => deleteEndpoint(ep.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Delivery Logs */}
      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-black uppercase">Delivery Logs</h2>
          <div className="flex items-center gap-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="DELIVERED">Delivered</option>
              <option value="RETRYING">Retrying</option>
              <option value="FAILED">Failed</option>
              <option value="PENDING">Pending</option>
            </Select>
            <Button size="sm" variant="outline" onClick={loadAll}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[10px] font-bold uppercase text-neutral-500 dark:border-neutral-800">
                <th className="py-2 pr-3">Event</th>
                <th className="py-2 pr-3">Endpoint</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">HTTP</th>
                <th className="py-2 pr-3">Attempts</th>
                <th className="py-2 pr-3">Latency</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="py-2 pr-3 font-mono">{d.event?.eventType}</td>
                  <td className="py-2 pr-3 font-semibold">{d.endpoint?.name}</td>
                  <td className="py-2 pr-3">
                    <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                  </td>
                  <td className="py-2 pr-3 font-mono">{d.responseCode ?? '—'}</td>
                  <td className="py-2 pr-3">{d.attempts}</td>
                  <td className="py-2 pr-3">{d.latencyMs ? `${d.latencyMs}ms` : '—'}</td>
                  <td className="py-2 text-right">
                    {(d.status === 'FAILED' || d.status === 'RETRYING') && (
                      <Button size="sm" variant="outline" onClick={() => retryDelivery(d.id)}>
                        Retry
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
