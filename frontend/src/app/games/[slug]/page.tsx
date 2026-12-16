import React from 'react';
import { notFound } from 'next/navigation';
import { API_BASE } from '@/lib/api';
import { GameDetailView } from '@/components/game-detail-view';

export const dynamic = 'force-dynamic';

async function getGameDetail(slug: string) {
  try {
    if (!API_BASE) return null;
    const res = await fetch(`${API_BASE}/public/games/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export default async function GameDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getGameDetail(slug);
  if (!data?.game) {
    notFound();
  }

  return (
    <GameDetailView
      game={data.game}
      activeTournaments={data.activeTournaments || []}
      previousTournaments={data.previousTournaments || []}
    />
  );
}
