import crypto from 'crypto';

export type GroupAllocationMethod = 'RANDOM' | 'MANUAL' | 'SEEDED' | 'SNAKE';
export type TieBreakerRule = 'POINTS' | 'HEAD_TO_HEAD' | 'SCORE_DIFF' | 'SCORE_FOR' | 'WINS';

export interface ScoringRules {
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
}

export interface GroupStandingsRow {
  teamId: string;
  teamName?: string;
  seed: number | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  scoreFor: number;
  scoreAgainst: number;
  scoreDiff: number;
  points: number;
  rank: number;
}

export interface SeededTeamInput {
  teamId: string;
  seed?: number | null;
}

/**
 * Generates group names ("Group A", "Group B", ...) or custom prefixes.
 */
export function buildGroupNames(count: number, prefix = 'Group'): Array<{ code: string; name: string }> {
  const result: Array<{ code: string; name: string }> = [];
  for (let i = 0; i < count; i++) {
    const code = String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '');
    result.push({ code, name: `${prefix} ${code}` });
  }
  return result;
}

/**
 * Allocates teams into balanced groups using RANDOM, SEEDED, or SNAKE seeding.
 * Guarantees no team appears in more than one group.
 */
export function allocateTeamsToGroups(
  teams: SeededTeamInput[],
  numGroups: number,
  method: GroupAllocationMethod = 'SNAKE'
): Array<SeededTeamInput[]> {
  if (numGroups < 1) throw new Error('numGroups must be at least 1');
  const uniqueMap = new Map<string, SeededTeamInput>();
  for (const t of teams) {
    if (!uniqueMap.has(t.teamId)) uniqueMap.set(t.teamId, t);
  }
  const list = Array.from(uniqueMap.values());
  const groups: Array<SeededTeamInput[]> = Array.from({ length: numGroups }, () => []);

  if (method === 'RANDOM') {
    for (let i = list.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    list.forEach((team, idx) => {
      groups[idx % numGroups].push(team);
    });
    return groups;
  }

  // Sort by seed ascending (unseeded last)
  const sorted = [...list].sort((a, b) => (a.seed ?? 99999) - (b.seed ?? 99999));

  if (method === 'SEEDED') {
    sorted.forEach((team, idx) => {
      groups[idx % numGroups].push(team);
    });
    return groups;
  }

  // SNAKE seeding (0..G-1, then G-1..0, alternating)
  sorted.forEach((team, idx) => {
    const row = Math.floor(idx / numGroups);
    const col = idx % numGroups;
    const targetGroup = row % 2 === 0 ? col : numGroups - 1 - col;
    groups[targetGroup].push(team);
  });
  return groups;
}

/**
 * Generates circle-method round-robin pairings without self-matches or duplicates.
 */
export function generateRoundRobinPairings(
  teamIds: string[],
  doubleRoundRobin = false
): Array<{ roundNumber: number; matchNumber: number; teamAId: string; teamBId: string }> {
  const unique = Array.from(new Set(teamIds));
  if (unique.length < 2) return [];

  const padded: Array<string | null> = [...unique];
  if (padded.length % 2 === 1) padded.push(null); // Bye slot

  const n = padded.length;
  const totalRounds = n - 1;
  const half = n / 2;
  const fixtures: Array<{ roundNumber: number; matchNumber: number; teamAId: string; teamBId: string }> = [];

  const rotating = padded.slice(1);
  const fixed = padded[0];

  for (let round = 0; round < totalRounds; round++) {
    const order = [fixed, ...rotating];
    let matchCounter = 1;
    for (let i = 0; i < half; i++) {
      const a = order[i];
      const b = order[n - 1 - i];
      if (a && b && a !== b) {
        const swap = round % 2 === 1 && i === 0;
        fixtures.push({
          roundNumber: round + 1,
          matchNumber: matchCounter++,
          teamAId: swap ? b : a,
          teamBId: swap ? a : b,
        });
      }
    }
    // Rotate clockwise
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  if (doubleRoundRobin) {
    const firstLegCount = fixtures.length;
    for (let i = 0; i < firstLegCount; i++) {
      const f = fixtures[i];
      fixtures.push({
        roundNumber: f.roundNumber + totalRounds,
        matchNumber: f.matchNumber,
        teamAId: f.teamBId,
        teamBId: f.teamAId,
      });
    }
  }

  return fixtures;
}

/**
 * Computes standings from verified/completed matches using configurable points & tie-breakers.
 */
export function computeGroupStandings(
  teams: Array<{ teamId: string; teamName?: string; seed?: number | null }>,
  matches: Array<{
    teamAId: string | null;
    teamBId: string | null;
    teamAScore: number;
    teamBScore: number;
    winnerTeamId: string | null;
    status: string;
  }>,
  scoring: ScoringRules = { winPoints: 3, drawPoints: 1, lossPoints: 0 },
  tieBreakers: TieBreakerRule[] = ['POINTS', 'HEAD_TO_HEAD', 'SCORE_DIFF', 'SCORE_FOR', 'WINS']
): GroupStandingsRow[] {
  const map = new Map<string, GroupStandingsRow>();
  for (const t of teams) {
    map.set(t.teamId, {
      teamId: t.teamId,
      teamName: t.teamName,
      seed: t.seed ?? null,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      scoreFor: 0,
      scoreAgainst: 0,
      scoreDiff: 0,
      points: 0,
      rank: 0,
    });
  }

  const verifiedStatuses = new Set(['COMPLETED', 'LOCKED']);
  const verifiedMatches = matches.filter((m) => verifiedStatuses.has(m.status) && m.teamAId && m.teamBId);

  for (const m of verifiedMatches) {
    const rowA = map.get(m.teamAId!);
    const rowB = map.get(m.teamBId!);
    if (!rowA || !rowB) continue;

    rowA.played += 1;
    rowB.played += 1;
    rowA.scoreFor += m.teamAScore;
    rowA.scoreAgainst += m.teamBScore;
    rowB.scoreFor += m.teamBScore;
    rowB.scoreAgainst += m.teamAScore;

    if (m.winnerTeamId === m.teamAId || (!m.winnerTeamId && m.teamAScore > m.teamBScore)) {
      rowA.wins += 1;
      rowA.points += scoring.winPoints;
      rowB.losses += 1;
      rowB.points += scoring.lossPoints;
    } else if (m.winnerTeamId === m.teamBId || (!m.winnerTeamId && m.teamBScore > m.teamAScore)) {
      rowB.wins += 1;
      rowB.points += scoring.winPoints;
      rowA.losses += 1;
      rowA.points += scoring.lossPoints;
    } else {
      rowA.draws += 1;
      rowB.draws += 1;
      rowA.points += scoring.drawPoints;
      rowB.points += scoring.drawPoints;
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    scoreDiff: r.scoreFor - r.scoreAgainst,
  }));

  const headToHeadCompare = (aId: string, bId: string): number => {
    let aPts = 0;
    let bPts = 0;
    for (const m of verifiedMatches) {
      const isPair =
        (m.teamAId === aId && m.teamBId === bId) || (m.teamAId === bId && m.teamBId === aId);
      if (!isPair) continue;
      if (m.winnerTeamId === aId) aPts += 1;
      else if (m.winnerTeamId === bId) bPts += 1;
    }
    return bPts - aPts;
  };

  rows.sort((a, b) => {
    for (const rule of tieBreakers) {
      let diff = 0;
      if (rule === 'POINTS') diff = b.points - a.points;
      else if (rule === 'HEAD_TO_HEAD') diff = headToHeadCompare(a.teamId, b.teamId);
      else if (rule === 'SCORE_DIFF') diff = b.scoreDiff - a.scoreDiff;
      else if (rule === 'SCORE_FOR') diff = b.scoreFor - a.scoreFor;
      else if (rule === 'WINS') diff = b.wins - a.wins;
      if (diff !== 0) return diff;
    }
    return (a.seed ?? 99999) - (b.seed ?? 99999);
  });

  rows.forEach((r, idx) => {
    r.rank = idx + 1;
  });
  return rows;
}

/**
 * Cross-pairs qualifiers across groups (e.g. A1 vs B2, B1 vs A2, C1 vs D2, D1 vs C2).
 */
export function orderQualifiersForKnockout(
  groupStandingsList: Array<{ groupCode: string; rows: GroupStandingsRow[] }>,
  qualifyPerGroup: number
): string[] {
  const ordered: string[] = [];
  if (groupStandingsList.length === 0) return ordered;

  // Pair adjacent groups cross-seeded: (G0 R1 vs G1 R2), (G1 R1 vs G0 R2)...
  for (let i = 0; i < groupStandingsList.length; i += 2) {
    const g1 = groupStandingsList[i];
    const g2 = groupStandingsList[i + 1];
    if (!g2) {
      for (let r = 0; r < qualifyPerGroup; r++) {
        if (g1.rows[r]) ordered.push(g1.rows[r].teamId);
      }
      continue;
    }
    for (let r = 0; r < qualifyPerGroup; r++) {
      const oppositeRank = qualifyPerGroup - 1 - r;
      if (g1.rows[r]) ordered.push(g1.rows[r].teamId);
      if (g2.rows[oppositeRank]) ordered.push(g2.rows[oppositeRank].teamId);
    }
  }
  return ordered;
}
