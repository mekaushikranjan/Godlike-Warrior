import { LEVEL_ORDER, type TournamentLevel } from '../shared';
import type { Tournament, HolidayEvent } from '@prisma/client';

export interface ClashWarning {
  severity: 'ERROR' | 'WARNING';
  type:
    | 'SAME_GAME_DATE_OVERLAP'
    | 'LEVEL_ORDER_VIOLATION'
    | 'ADVANCEMENT_BUFFER_VIOLATION'
    | 'HOLIDAY_OR_EXAM_OVERLAP';
  tournamentId: string;
  tournamentName: string;
  relatedId?: string;
  message: string;
}

function datesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function detectSeasonClashes(
  tournaments: Tournament[],
  holidays: HolidayEvent[],
  advancementBufferDays = 5
): ClashWarning[] {
  const warnings: ClashWarning[] = [];
  const active = tournaments.filter((t) => !t.isCancelled);

  for (let i = 0; i < active.length; i++) {
    const a = active[i];
    const aStart = new Date(a.startDate);
    const aEnd = new Date(a.endDate);

    // Check holiday / exam / festival overlaps
    for (const h of holidays) {
      const stateMatch = !h.state || !a.state || h.state.toLowerCase() === a.state.toLowerCase();
      if (stateMatch && datesOverlap(aStart, aEnd, new Date(h.startDate), new Date(h.endDate))) {
        warnings.push({
          severity: h.category === 'EXAM_PERIOD' ? 'ERROR' : 'WARNING',
          type: 'HOLIDAY_OR_EXAM_OVERLAP',
          tournamentId: a.id,
          tournamentName: a.name,
          relatedId: h.id,
          message: `"${a.name}" overlaps with ${h.category} "${h.title}" (${new Date(h.startDate).toDateString()} - ${new Date(h.endDate).toDateString()}).`,
        });
      }
    }

    for (let j = i + 1; j < active.length; j++) {
      const b = active[j];
      if (a.gameId !== b.gameId) continue;

      const bStart = new Date(b.startDate);
      const bEnd = new Date(b.endDate);

      // Same game overlapping dates
      if (datesOverlap(aStart, aEnd, bStart, bEnd)) {
        warnings.push({
          severity: 'WARNING',
          type: 'SAME_GAME_DATE_OVERLAP',
          tournamentId: a.id,
          tournamentName: a.name,
          relatedId: b.id,
          message: `"${a.name}" (${a.level}) overlaps in dates with "${b.name}" (${b.level}) for the same game.`,
        });
      }

      // Pipeline level ordering + advancement buffer rule (PDF §4.2)
      if (a.type === 'PIPELINE' && b.type === 'PIPELINE') {
        const rankA = LEVEL_ORDER[a.level as TournamentLevel];
        const rankB = LEVEL_ORDER[b.level as TournamentLevel];
        if (rankA !== rankB) {
          const lower = rankA < rankB ? a : b;
          const upper = rankA < rankB ? b : a;
          const lowerEnd = new Date(lower.endDate);
          const upperStart = new Date(upper.startDate);
          const minUpperStart = new Date(
            lowerEnd.getTime() + advancementBufferDays * 24 * 60 * 60 * 1000
          );

          if (upperStart < lowerEnd) {
            warnings.push({
              severity: 'ERROR',
              type: 'LEVEL_ORDER_VIOLATION',
              tournamentId: upper.id,
              tournamentName: upper.name,
              relatedId: lower.id,
              message: `Higher level "${upper.name}" (${upper.level}) starts before lower level "${lower.name}" (${lower.level}) ends.`,
            });
          } else if (upperStart < minUpperStart) {
            warnings.push({
              severity: 'WARNING',
              type: 'ADVANCEMENT_BUFFER_VIOLATION',
              tournamentId: upper.id,
              tournamentName: upper.name,
              relatedId: lower.id,
              message: `"${upper.name}" (${upper.level}) starts within the ${advancementBufferDays}-day advancement buffer after "${lower.name}" (${lower.level}).`,
            });
          }
        }
      }
    }
  }

  return warnings;
}
