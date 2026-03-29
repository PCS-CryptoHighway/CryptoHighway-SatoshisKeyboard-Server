import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import { depositFunds } from '../wallet/wallet.service';
import { lfaClaimCommandSchema, lfaSubmitScoreCommandSchema } from './lfa.schema';
import { leaderboardQueue } from '../leaderboard/leaderboard.queue';
import { LeaderboardPeriodType } from '@prisma/client';
import { getPeriodStartsForDate } from '../../utils/time';
import logger from '../../core/config/logger';
import { calculateItemStats } from '../items/item.blueprint';
import { getActiveBadgePassives } from './badge/badge.service';

export const claimLfa = async (cmd: unknown) => {
  try {
    const parsed = validate(lfaClaimCommandSchema, cmd);
    const { userId, combo } = parsed;

    await prisma.$transaction(async tx => {
      // 1. Check if ULTIMATE_MASTER is equipped for LFA
      const equippedUltimate = await tx.userItemEquipment.findFirst({
        where: {
          userId,
          gameSlug: 'lfa', // LFA game slug
          userItem: {
            item: { itemCode: 'ULTIMATE_MASTER' }
          }
        },
        include: {
          userItem: true
        }
      });

      let finalAmount = combo;

      if (equippedUltimate) {
        // 2. Calculate multiplier based on level
        const stats = calculateItemStats('ULTIMATE_MASTER', equippedUltimate.userItem.level);
        if (stats && stats.usdMultiplier) {
          finalAmount = combo * stats.usdMultiplier;
          logger.info(`LFA Claim: Equipped multiplier applied. Original: ${combo}, Multiplier: ${stats.usdMultiplier}, Final: ${finalAmount}`);
        }
      }

      // 3. Badge passive: if all 3 set items equipped, add badge multiplier
      const badgePassives = await getActiveBadgePassives(userId);
      if (badgePassives && badgePassives.usdMultiplier) {
        const badgeBonus = combo * badgePassives.usdMultiplier;
        finalAmount += badgeBonus;
        logger.info(`LFA Claim: Badge passive applied. Badge multiplier: ${badgePassives.usdMultiplier}, Badge bonus: ${badgeBonus}, New total: ${finalAmount}`);
      }

      // 4. Deposit final calculated amount
      await depositFunds(tx, {
        userId: userId,
        amount: finalAmount,
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Lfa');
  }
};

export const submitLfaScore = async (cmd: unknown) => {
  try {
    const parsed = validate(lfaSubmitScoreCommandSchema, cmd);
    const { userId, score, mr } = parsed;

    const scoredAt = new Date();

    await prisma.lFAScoreEntry.create({
      data: {
        userId,
        score,
        mr,
        scoredAt,
      },
    });

    await leaderboardQueue.add('entry', {
      kind: 'LFA',
      userId,
      score,
      mr,
      scoredAt: scoredAt.toISOString(),
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Lfa');
  }
};

function resolveCurrentPeriod(type: LeaderboardPeriodType): { periodStart: Date } {
  const now = new Date();
  const periods = getPeriodStartsForDate(now);

  const match = periods.find(p => p.periodType === type);
  return { periodStart: match ? match.periodStart : new Date(0) };
}

export const getUserLfaStats = async (
  userId: string,
  periodType: LeaderboardPeriodType = 'DAILY',
) => {
  const { periodStart } = resolveCurrentPeriod(periodType);
  logger.debug('getUserLfaStats.start', { userId, periodType, periodStart });

  const bestEntry = await prisma.lfaLeaderboard.findUnique({
    where: {
      userId_periodType_periodStart: {
        userId,
        periodType,
        periodStart,
      },
    },
  });

  let bestRank = null;
  if (bestEntry) {
    const betterCount = await prisma.lfaLeaderboard.count({
      where: {
        periodType,
        periodStart,
        OR: [
          { bestScore: { gt: bestEntry.bestScore } },
          { bestScore: bestEntry.bestScore, mr: { gt: bestEntry.mr } },
        ],
      },
    });
    bestRank = betterCount + 1;
  }

  const lastEntry = await prisma.lFAScoreEntry.findFirst({
    where: {
      userId,
      scoredAt: { gte: periodStart },
    },
    orderBy: { scoredAt: 'desc' },
  });

  let lastRank = null;
  if (lastEntry) {
    const betterCountForLast = await prisma.lfaLeaderboard.count({
      where: {
        periodType,
        periodStart,
        OR: [
          { bestScore: { gt: lastEntry.score } },
          { bestScore: lastEntry.score, mr: { gt: lastEntry.mr } },
        ],
      },
    });
    lastRank = betterCountForLast + 1;
  }

  return {
    periodType,
    best: bestEntry
      ? {
          score: bestEntry.bestScore.toString(),
          mr: bestEntry.mr.toString(),
          rank: bestRank?.toString() ?? null,
        }
      : null,
    last: lastEntry
      ? {
          score: lastEntry.score.toString(),
          mr: lastEntry.mr.toString(),
          rank: lastRank?.toString() ?? null,
          isBest: bestEntry
            ? lastEntry.score === bestEntry.bestScore && lastEntry.mr === bestEntry.mr
            : true,
        }
      : null,
  };
};
