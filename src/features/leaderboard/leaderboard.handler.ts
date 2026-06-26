import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import {
  LeaderboardJobPayload,
  MineriftLeaderboardJob,
  FightArenaLeaderboardJob,
  MergefallLeaderboardJob,
  MarketLeaderboardJob,
  LfaLeaderboardJob,
} from './leaderboard.queue';
import { getPeriodStartsForDate } from '../../utils/time';

export async function handleLeaderboardJob(payload: LeaderboardJobPayload) {
  switch (payload.kind) {
    case 'MINERIFT':
      return handleMineriftLeaderboard(payload);
    case 'FIGHT_ARENA':
      return handleFightArenaLeaderboard(payload);
    case 'MERGEFALL':
      return handleMergefallLeaderboard(payload);
    case 'MARKET':
      return handleMarketLeaderboard(payload);
    case 'LFA':
      return handleLfaLeaderboard(payload);
    default: {
      const _exhaustive: never = payload;
      logger.warn('[LeaderboardHandler] unknown payload kind', payload);
    }
  }
}

/* ---------------- MINERIFT ---------------- */

async function handleMineriftLeaderboard(job: MineriftLeaderboardJob) {
  const scoredAt = new Date(job.scoredAt);
  const periods = getPeriodStartsForDate(scoredAt);

  logger.debug('[LeaderboardHandler] MINERIFT start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.mineriftLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      const playCountInc = 1;

      if (!existing) {
        await tx.mineriftLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            bestScoreMs: job.scoreMs,
            bestScoredAt: scoredAt,
            bestRankInRoom: job.rankInRoom,
            bestRoomId: job.roomId,
            playCount: playCountInc,
          },
        });
        return;
      }

      // Daha iyi mi? (daha düşük ms, sonra daha erken scoredAt, sonra daha düşük rankInRoom)
      const isBetter =
        job.scoreMs < existing.bestScoreMs ||
        (job.scoreMs === existing.bestScoreMs &&
          (scoredAt < existing.bestScoredAt ||
            (scoredAt.getTime() === existing.bestScoredAt.getTime() &&
              job.rankInRoom < existing.bestRankInRoom)));

      await tx.mineriftLeaderboard.update({
        where: { id: existing.id },
        data: isBetter
          ? {
              bestScoreMs: job.scoreMs,
              bestScoredAt: scoredAt,
              bestRankInRoom: job.rankInRoom,
              bestRoomId: job.roomId,
              playCount: existing.playCount + playCountInc,
            }
          : {
              playCount: existing.playCount + playCountInc,
            },
      });
    });
  }

  logger.debug('[LeaderboardHandler] MINERIFT done', { userId: job.userId });
}

/* ---------------- FIGHT ARENA ---------------- */

async function handleFightArenaLeaderboard(job: FightArenaLeaderboardJob) {
  const finishedAt = new Date(job.finishedAt);
  const periods = getPeriodStartsForDate(finishedAt);
  const winInc = job.didWin ? 1 : 0;
  const lossInc = job.didWin ? 0 : 1;

  logger.debug('[LeaderboardHandler] FIGHT_ARENA start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.fightArenaLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        const matches = 1;
        const wins = winInc;
        const losses = lossInc;
        const winRate = matches > 0 ? new Decimal((wins * 100) / matches) : new Decimal(0);

        await tx.fightArenaLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            wins,
            losses,
            matches,
            winRate,
            lastMatchAt: finishedAt,
          },
        });
        return;
      }

      const wins = existing.wins + winInc;
      const losses = existing.losses + lossInc;
      const matches = existing.matches + 1;
      const winRate = matches > 0 ? new Decimal((wins * 100) / matches) : new Decimal(0);

      await tx.fightArenaLeaderboard.update({
        where: { id: existing.id },
        data: {
          wins,
          losses,
          matches,
          winRate,
          lastMatchAt: finishedAt,
        },
      });
    });
  }

  logger.debug('[LeaderboardHandler] FIGHT_ARENA done', { userId: job.userId });
}

/* ---------------- MERGEFALL ---------------- */

async function handleMergefallLeaderboard(job: MergefallLeaderboardJob) {
  const finishedAt = new Date(job.finishedAt);
  const periods = getPeriodStartsForDate(finishedAt);

  logger.debug('[LeaderboardHandler] MERGEFALL start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.mergefallLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        await tx.mergefallLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
            bestRunId: job.runId,
            bestFinishedAt: finishedAt,
            playCount: 1,
          },
        });
        return;
      }

      const isBetter = job.score > existing.bestScore;

      await tx.mergefallLeaderboard.update({
        where: { id: existing.id },
        data: isBetter
          ? {
              bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
              bestRunId: job.runId,
              bestFinishedAt: finishedAt,
              playCount: existing.playCount + 1,
            }
          : {
              playCount: existing.playCount + 1,
            },
      });
    });
  }

  logger.debug('[LeaderboardHandler] MERGEFALL done', { userId: job.userId });
}

/* ---------------- MARKET ---------------- */

async function handleMarketLeaderboard(job: MarketLeaderboardJob) {
  const closedAt = new Date(job.closedAt);
  const periods = getPeriodStartsForDate(closedAt);
  const pnlPercent = new Decimal(job.pnlPercent);

  logger.debug('[LeaderboardHandler] MARKET start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.marketLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        await tx.marketLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            positionsCount: 1,
            sumPnlPercent: pnlPercent,
            avgPnlPercent: pnlPercent,
            lastPositionClosedAt: closedAt,
          },
        });
        return;
      }

      const positionsCount = existing.positionsCount + 1;
      const sumPnlPercent = existing.sumPnlPercent.plus(pnlPercent);
      const avgPnlPercent = sumPnlPercent.div(positionsCount);

      await tx.marketLeaderboard.update({
        where: { id: existing.id },
        data: {
          positionsCount,
          sumPnlPercent,
          avgPnlPercent,
          lastPositionClosedAt: closedAt,
        },
      });
    });
  }

  logger.debug('[LeaderboardHandler] MARKET done', { userId: job.userId });
}

/* ---------------- LFA ---------------- */

async function handleLfaLeaderboard(job: LfaLeaderboardJob) {
  const scoredAt = new Date(job.scoredAt);
  const periods = getPeriodStartsForDate(scoredAt);

  logger.debug('[LeaderboardHandler] LFA start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.lfaLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        await tx.lfaLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
            mr: job.mr,
            bestScoredAt: scoredAt,
            playCount: 1,
          },
        });
        return;
      }

      const isBetter =
        job.score > existing.bestScore ||
        (job.score === existing.bestScore && job.mr > (existing.mr ?? 0));

      await tx.lfaLeaderboard.update({
        where: { id: existing.id },
        data: isBetter
          ? {
              bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
              mr: job.mr,
              bestScoredAt: scoredAt,
              playCount: existing.playCount + 1,
            }
          : {
              playCount: existing.playCount + 1,
            },
      });
    });
  }

  logger.debug('[LeaderboardHandler] LFA done', { userId: job.userId });
}
