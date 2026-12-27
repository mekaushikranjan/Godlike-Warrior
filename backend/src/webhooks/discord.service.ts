import type { DomainEventEnvelope } from '../events/event-types';

const DISCORD_COLORS: Record<string, number> = {
  'tournament.created': 0xc6a15b,
  'tournament.started': 0x10b981,
  'tournament.completed': 0xf59e0b,
  'group.allocation_completed': 0x3b82f6,
  'qualification.completed': 0x8b5cf6,
  'match.scheduled': 0x64748b,
  'match.result_verified': 0x10b981,
  'webhook.test': 0xc6a15b,
};

export function isDiscordWebhookUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === 'discord.com' ||
      parsed.hostname === 'discordapp.com' ||
      parsed.hostname.endsWith('.discord.com')
    ) && parsed.pathname.includes('/api/webhooks/');
  } catch {
    return false;
  }
}

export function buildDiscordEmbedPayload(event: DomainEventEnvelope): Record<string, unknown> {
  const data = (event.data || {}) as Record<string, any>;
  const frontendUrl = (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');
  const tournamentUrl = frontendUrl && data.tournamentId ? `${frontendUrl}/tournaments/${data.tournamentId}` : undefined;

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [];
  if (data.gameName) fields.push({ name: 'Game', value: String(data.gameName), inline: true });
  if (data.tournamentName) fields.push({ name: 'Tournament', value: String(data.tournamentName), inline: true });
  if (data.groupName) fields.push({ name: 'Group', value: String(data.groupName), inline: true });
  if (data.teamAName && data.teamBName) {
    fields.push({
      name: 'Matchup',
      value: `${data.teamAName} (${data.teamAScore ?? 0}) vs (${data.teamBScore ?? 0}) ${data.teamBName}`,
      inline: false,
    });
  }
  if (data.winnerTeamName) {
    fields.push({ name: 'Winner', value: String(data.winnerTeamName), inline: true });
  }
  if (data.qualifiedCount !== undefined) {
    fields.push({ name: 'Qualified Teams', value: String(data.qualifiedCount), inline: true });
  }

  return {
    username: 'GodLike Warriors Circuit',
    embeds: [
      {
        title: `GodLike Warriors • ${event.type}`,
        description: data.summary ? String(data.summary) : `Event ${event.type} recorded for ${event.entityType} (${event.entityId}).`,
        url: tournamentUrl,
        color: DISCORD_COLORS[event.type] ?? 0xc6a15b,
        fields,
        timestamp: event.occurredAt,
        footer: {
          text: `Event ID: ${event.id}`,
        },
      },
    ],
  };
}
