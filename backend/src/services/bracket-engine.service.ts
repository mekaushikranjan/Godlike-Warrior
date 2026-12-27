import type { Prisma } from '@prisma/client';
import { computeGroupStandings, type ScoringRules, type TieBreakerRule } from './tournament-engine.service';

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function roundLabel(roundSize: number): string {
  if (roundSize === 2) return 'Grand Final';
  if (roundSize === 4) return 'Semifinal';
  if (roundSize === 8) return 'Quarterfinal';
  return `Round of ${roundSize}`;
}

/**
 * Generates a full Single Elimination or Double Elimination bracket inside a transaction,
 * linking nextWinnerMatchId / nextLoserMatchId and auto-advancing BYEs.
 */
export async function generateKnockoutBracketTx(
  tx: Prisma.TransactionClient,
  params: {
    tournamentId: string;
    stageId?: string | null;
    teamIds: string[];
    format: 'SINGLE_ELIMINATION' | 'DOUBLE_ELIMINATION' | string;
    thirdPlaceMatch?: boolean;
  }
) {
  const uniqueTeams = Array.from(new Set(params.teamIds));
  if (uniqueTeams.length < 2) {
    throw new Error('At least 2 teams are required to generate a knockout bracket.');
  }

  const size = nextPow2(uniqueTeams.length);
  const totalWinnerRounds = Math.log2(size);
  const padded: Array<string | null> = [...uniqueTeams];
  while (padded.length < size) padded.push(null);

  // Create winner rounds from Final backwards or Round 1 forwards, then link
  const winnerRounds: Array<Array<{ id: string; teamAId: string | null; teamBId: string | null }>> = [];

  for (let r = 1; r <= totalWinnerRounds; r++) {
    const matchCount = size / Math.pow(2, r);
    const roundSize = size / Math.pow(2, r - 1);
    const label = roundLabel(roundSize);
    const createdRound: Array<{ id: string; teamAId: string | null; teamBId: string | null }> = [];

    for (let m = 1; m <= matchCount; m++) {
      const teamAId = r === 1 ? padded[(m - 1) * 2] : null;
      const teamBId = r === 1 ? padded[(m - 1) * 2 + 1] : null;
      const isBye = r === 1 && teamAId && !teamBId;

      const created = await tx.match.create({
        data: {
          tournamentId: params.tournamentId,
          stageId: params.stageId || null,
          bracketType: params.format === 'DOUBLE_ELIMINATION' && r === totalWinnerRounds ? 'WINNERS' : 'WINNERS',
          roundNumber: r,
          matchNumber: m,
          bracketSlot: `${label} ${matchCount > 1 ? `#${m}` : ''}`.trim(),
          teamAId,
          teamBId,
          status: isBye ? 'COMPLETED' : 'SCHEDULED',
          winnerTeamId: isBye ? teamAId : null,
        },
        select: { id: true, teamAId: true, teamBId: true },
      });
      createdRound.push(created);
    }
    winnerRounds.push(createdRound);
  }

  // Link Winners Bracket matches
  for (let r = 0; r < totalWinnerRounds - 1; r++) {
    const current = winnerRounds[r];
    const next = winnerRounds[r + 1];
    for (let i = 0; i < current.length; i++) {
      const targetMatch = next[Math.floor(i / 2)];
      const slot = i % 2 === 0 ? 'A' : 'B';
      await tx.match.update({
        where: { id: current[i].id },
        data: {
          nextWinnerMatchId: targetMatch.id,
          nextWinnerSlot: slot,
        },
      });
      // Auto-advance Round 1 BYE into Round 2
      if (r === 0 && current[i].teamAId && !current[i].teamBId) {
        await tx.match.update({
          where: { id: targetMatch.id },
          data: slot === 'A' ? { teamAId: current[i].teamAId } : { teamBId: current[i].teamAId },
        });
      }
    }
  }

  let extraMatchesCount = 0;

  // Optional 3rd-place match for Single Elimination with >= 4 teams
  if (params.format !== 'DOUBLE_ELIMINATION' && params.thirdPlaceMatch && totalWinnerRounds >= 2) {
    const sfRound = winnerRounds[totalWinnerRounds - 2];
    if (sfRound.length === 2) {
      const thirdMatch = await tx.match.create({
        data: {
          tournamentId: params.tournamentId,
          stageId: params.stageId || null,
          bracketType: 'THIRD_PLACE',
          roundNumber: totalWinnerRounds,
          matchNumber: 2,
          bracketSlot: '3rd Place Match',
          status: 'SCHEDULED',
        },
      });
      await Promise.all([
        tx.match.update({
          where: { id: sfRound[0].id },
          data: { nextLoserMatchId: thirdMatch.id, nextLoserSlot: 'A' },
        }),
        tx.match.update({
          where: { id: sfRound[1].id },
          data: { nextLoserMatchId: thirdMatch.id, nextLoserSlot: 'B' },
        }),
      ]);
      extraMatchesCount += 1;
    }
  }

  // Double Elimination: Losers Bracket + Grand Final
  if (params.format === 'DOUBLE_ELIMINATION' && totalWinnerRounds >= 2) {
    const grandFinal = await tx.match.create({
      data: {
        tournamentId: params.tournamentId,
        stageId: params.stageId || null,
        bracketType: 'GRAND_FINAL',
        roundNumber: totalWinnerRounds + 1,
        matchNumber: 1,
        bracketSlot: 'Grand Final',
        status: 'SCHEDULED',
      },
    });
    const winnersFinal = winnerRounds[totalWinnerRounds - 1][0];
    await tx.match.update({
      where: { id: winnersFinal.id },
      data: { nextWinnerMatchId: grandFinal.id, nextWinnerSlot: 'A' },
    });

    // Build exact Losers Bracket for 4, 8, 16, 32+ teams:
    // L = 2 * (W - 1) rounds.
    // LB R1 receives WB R1 losers (2-to-1).
    // Even LB rounds (2, 4, 6...) are drop-down rounds: LB R(2k-1) winners -> slot A, WB R(k+1) losers -> slot B (cross-seeded).
    // Odd LB rounds > 1 (3, 5, 7...) are consolidation rounds: LB R(2k) winners -> 2-to-1 into LB R(2k+1) slots A & B.
    const losersRoundsCount = (totalWinnerRounds - 1) * 2;
    const losersRounds: Array<Array<{ id: string }>> = [];
    for (let lr = 1; lr <= losersRoundsCount; lr++) {
      const count = Math.max(1, Math.floor(size / Math.pow(2, Math.ceil(lr / 2) + 1)));
      const arr: Array<{ id: string }> = [];
      for (let m = 1; m <= count; m++) {
        const lm = await tx.match.create({
          data: {
            tournamentId: params.tournamentId,
            stageId: params.stageId || null,
            bracketType: 'LOSERS',
            roundNumber: lr,
            matchNumber: m,
            bracketSlot: lr === losersRoundsCount ? 'Losers Final' : `LB R${lr}-M${m}`,
            status: 'SCHEDULED',
          },
          select: { id: true },
        });
        arr.push(lm);
      }
      losersRounds.push(arr);
    }

    // 1. Link LB rounds sequentially
    for (let lr = 0; lr < losersRounds.length - 1; lr++) {
      const cur = losersRounds[lr];
      const nxt = losersRounds[lr + 1];
      const isDropDownNext = cur.length === nxt.length;
      for (let i = 0; i < cur.length; i++) {
        const target = isDropDownNext ? nxt[i] : nxt[Math.floor(i / 2)];
        const slot = isDropDownNext ? 'A' : i % 2 === 0 ? 'A' : 'B';
        await tx.match.update({
          where: { id: cur[i].id },
          data: { nextWinnerMatchId: target.id, nextWinnerSlot: slot },
        });
      }
    }

    // 2. Link Losers Final -> Grand Final B
    const losersFinal = losersRounds[losersRounds.length - 1][0];
    await tx.match.update({
      where: { id: losersFinal.id },
      data: { nextWinnerMatchId: grandFinal.id, nextWinnerSlot: 'B' },
    });

    // 3. Link WB R1 losers -> LB R1 (2-to-1)
    const wr1 = winnerRounds[0];
    const lb1 = losersRounds[0];
    for (let i = 0; i < wr1.length; i++) {
      const target = lb1[Math.floor(i / 2)];
      await tx.match.update({
        where: { id: wr1[i].id },
        data: { nextLoserMatchId: target.id, nextLoserSlot: i % 2 === 0 ? 'A' : 'B' },
      });
    }

    // 4. Link intermediate & final WB rounds (wbIdx = 1 .. W-1) -> even LB rounds (lbIdx = 2*wbIdx - 1) slot B (reversed order to avoid early rematches)
    for (let wbIdx = 1; wbIdx < totalWinnerRounds; wbIdx++) {
      const wbRound = winnerRounds[wbIdx];
      const lbDropIdx = 2 * wbIdx - 1;
      const lbTargetRound = losersRounds[lbDropIdx];
      if (!lbTargetRound) continue;
      for (let i = 0; i < wbRound.length; i++) {
        const targetIdx = lbTargetRound.length - 1 - i;
        const target = lbTargetRound[Math.max(0, Math.min(lbTargetRound.length - 1, targetIdx))];
        await tx.match.update({
          where: { id: wbRound[i].id },
          data: { nextLoserMatchId: target.id, nextLoserSlot: 'B' },
        });
      }
    }
    extraMatchesCount += 1 + losersRounds.reduce((acc, r) => acc + r.length, 0);
  }

  return {
    totalMatches: winnerRounds.reduce((acc, r) => acc + r.length, 0) + extraMatchesCount,
    rounds: totalWinnerRounds,
  };
}

/**
 * Advances winner (and loser if nextLoserMatchId exists) and refreshes group standings if match is in a group.
 */
export async function syncAfterMatchVerifiedTx(
  tx: Prisma.TransactionClient,
  matchId: string
) {
  const match = await tx.match.findUnique({ where: { id: matchId } });
  if (!match || !['COMPLETED', 'LOCKED'].includes(match.status)) return;

  if (match.winnerTeamId && match.nextWinnerMatchId) {
    await tx.match.update({
      where: { id: match.nextWinnerMatchId },
      data:
        match.nextWinnerSlot === 'B'
          ? { teamBId: match.winnerTeamId }
          : { teamAId: match.winnerTeamId },
    });
  }

  const loserId =
    match.winnerTeamId && match.teamAId && match.teamBId
      ? match.winnerTeamId === match.teamAId
        ? match.teamBId
        : match.teamAId
      : null;

  if (loserId && match.nextLoserMatchId) {
    await tx.match.update({
      where: { id: match.nextLoserMatchId },
      data: match.nextLoserSlot === 'B' ? { teamBId: loserId } : { teamAId: loserId },
    });
  }

  if (match.groupId) {
    const [groupTeams, groupMatches, tournament] = await Promise.all([
      tx.stageTeam.findMany({
        where: { groupId: match.groupId },
        include: { team: { select: { name: true } } },
      }),
      tx.match.findMany({ where: { groupId: match.groupId } }),
      tx.tournament.findUnique({ where: { id: match.tournamentId }, select: { groupConfig: true } }),
    ]);

    const cfg = (tournament?.groupConfig as any) || {};
    const scoring: ScoringRules = {
      winPoints: Number(cfg?.scoring?.win ?? 3),
      drawPoints: Number(cfg?.scoring?.draw ?? 1),
      lossPoints: Number(cfg?.scoring?.loss ?? 0),
    };
    const tieBreakers: TieBreakerRule[] = Array.isArray(cfg?.tieBreakers)
      ? cfg.tieBreakers
      : ['POINTS', 'HEAD_TO_HEAD', 'SCORE_DIFF', 'SCORE_FOR', 'WINS'];

    const rows = computeGroupStandings(
      groupTeams.map((gt) => ({ teamId: gt.teamId, teamName: gt.team.name, seed: gt.seed })),
      groupMatches,
      scoring,
      tieBreakers
    );

    await Promise.all(
      rows.map((r) =>
        tx.stageTeam.updateMany({
          where: { groupId: match.groupId!, teamId: r.teamId },
          data: {
            played: r.played,
            wins: r.wins,
            draws: r.draws,
            losses: r.losses,
            scoreFor: r.scoreFor,
            scoreAgainst: r.scoreAgainst,
            points: r.points,
            rank: r.rank,
          },
        })
      )
    );
  }
}
