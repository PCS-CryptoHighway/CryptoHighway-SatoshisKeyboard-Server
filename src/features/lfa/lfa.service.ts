import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import { depositFunds } from '../wallet/wallet.service';
import {
  lfaClaimCommandSchema,
  lfaSubmitScoreCommandSchema,
  LfaSubmitScoreCommand,
} from './lfa.schema';
import { comboToUsdNumber } from './lfa.config';
import { leaderboardQueue } from '../leaderboard/leaderboard.queue';
import { LeaderboardPeriodType } from '@prisma/client';
import { getPeriodStartsForDate } from '../../utils/time';
import logger from '../../core/config/logger';

/**
 * Overload claim - combo sayısını USD'ye çevirip cüzdana ekler.
 */
export const claimLfa = async (cmd: unknown) => {
  try {
    const parsed = validate(lfaClaimCommandSchema, cmd);
    const { userId, combo } = parsed;
    
    // Combo'yu USD'ye çevir
    const usdAmount = comboToUsdNumber(combo);
    
    logger.info('lfa.claim.start', { userId, combo, usdAmount });
    
    await prisma.$transaction(async tx => {
      await depositFunds(tx, {
        userId: userId,
        amount: usdAmount,
        currency: 'USD',
      });
    });
    
    logger.info('lfa.claim.success', { userId, combo, usdAmount });
    
    return { combo, usdAmount };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Lfa');
  }
};

/**
 * Overload submit - combo sayısını leaderboard'a kaydeder.
 * Artık mr yerine sadece combo kullanılıyor.
 */
export const submitLfaScore = async (cmd: unknown) => {
  try {
    const parsed = validate(lfaSubmitScoreCommandSchema, cmd);
    const { userId, combo } = parsed;

    const scoredAt = new Date();

    logger.info('lfa.submit.start', { userId, combo });

    await prisma.lFAScoreEntry.create({
      data: {
        userId,
        score: combo, // combo değerini score olarak kaydet
        mr: combo,    // legacy uyumluluk - combo değerini mr olarak da kaydet
        scoredAt,
      },
    });

    await leaderboardQueue.add('entry', {
      kind: 'LFA',
      userId,
      score: combo,
      mr: combo,
      scoredAt: scoredAt.toISOString(),
    });

    logger.info('lfa.submit.success', { userId, combo });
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
    // Sıralama: en yüksek combo (bestScore olarak saklanıyor)
    const betterCount = await prisma.lfaLeaderboard.count({
      where: {
        periodType,
        periodStart,
        bestScore: { gt: bestEntry.bestScore },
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
        bestScore: { gt: lastEntry.score },
      },
    });
    lastRank = betterCountForLast + 1;
  }

  return {
    periodType,
    best: bestEntry
      ? {
          combo: bestEntry.bestScore.toString(), // artık combo olarak döndür
          rank: bestRank?.toString() ?? null,
        }
      : null,
    last: lastEntry
      ? {
          combo: lastEntry.score.toString(), // artık combo olarak döndür
          rank: lastRank?.toString() ?? null,
          isBest: bestEntry
            ? lastEntry.score === bestEntry.bestScore
            : true,
        }
      : null,
  };
};

