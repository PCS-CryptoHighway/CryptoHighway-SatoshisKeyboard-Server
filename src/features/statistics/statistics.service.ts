import { LeaderboardPeriodType } from '@prisma/client';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import prisma from '../../core/config/db';
import { resolveCurrentPeriod } from '../../utils/time';
import {
  UserLeaderboardStatistics,
  PeriodBestRanks,
  AllTimeRankInfo,
  SealedRankEntry,
} from './statistics.types';
import { lfaSira } from '../leaderboard/leaderboard.service';

export const getUserLeaderboardStatistics = async (
  title: string,
  userId: string,
): Promise<UserLeaderboardStatistics> => {
  try {
    switch (title) {
      case 'lfa':
        return getLfaUserStatistics(userId);
      case 'mergefall':
        return getMergefallUserStatistics(userId);
      case 'minerift':
        return getMineriftUserStatistics(userId);
      case 'fightarena':
        return getFightArenaUserStatistics(userId);
      case 'market':
        return getMarketUserStatistics(userId);
      default:
        throw new HttpError(400, 'Invalid leaderboard title');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Statistics');
  }
};

/* ---------------- LFA STATISTICS ---------------- */

async function getLfaUserStatistics(userId: string): Promise<UserLeaderboardStatistics> {
  const [daily, weekly, monthly, allTime, sealed] = await Promise.all([
    getLfaPastBestRanks(userId, 'DAILY'),
    getLfaPastBestRanks(userId, 'WEEKLY'),
    getLfaPastBestRanks(userId, 'MONTHLY'),
    getLfaAllTimeRankInfo(userId),
    getLfaSealedRanks(userId),
  ]);

  return { daily, weekly, monthly, allTime, sealed };
}

const MUHUR_SAYISI = 12;
const KAPANAN_DONEMLER: LeaderboardPeriodType[] = ['DAILY', 'WEEKLY', 'MONTHLY'];

/**
 * 🆕 F25.9 — KAPANIŞ TÖRENİ: *sessiz DB yazımı bir kapanış değildir.*
 *
 * Gün/hafta/ay kapanınca sıra MÜHÜRLENİR ve profile tarihli düşer
 * (*"Hafta 34 · #7 · mühürlendi"*). Mühür SUNUCUDAN: `LfaLeaderboard` satırı
 * dönem kapanınca silinmez (yalnız Redis ZSET sıfırlanır) — sıra oradan, aynı
 * anahtarla (`lfaSira`); mühür ANI ise ödül dağıtım defterinin `processedAt`ı
 * (COMPLETED*). Defter satırı yoksa `sealedAt: null` — "mühür bekliyor";
 * tarih UYDURULMAZ. Hiçbir SKU tarih basamaz; satın alınamaz.
 */
async function getLfaSealedRanks(userId: string): Promise<SealedRankEntry[]> {
  // "Kapanmış" = dönem tipine göre GÜNCEL dönemin başlangıcından önce.
  const kapaliKosulu = KAPANAN_DONEMLER.map(p => ({
    periodType: p,
    periodStart: { lt: resolveCurrentPeriod(p).periodStart },
  }));
  const kapananlar = await prisma.lfaLeaderboard.findMany({
    where: { userId, OR: kapaliKosulu },
    orderBy: { periodStart: 'desc' },
    take: MUHUR_SAYISI,
    select: { periodType: true, periodStart: true },
  });
  if (kapananlar.length === 0) return [];

  const defter = await prisma.leaderboardRewardDistribution.findMany({
    where: {
      leaderboardId: 'lfa',
      OR: kapananlar.map(k => ({ periodType: k.periodType, periodStart: k.periodStart })),
    },
    select: { periodType: true, periodStart: true, status: true, processedAt: true },
  });
  const muhurAni = new Map<string, Date>();
  for (const d of defter) {
    // Yalnız fiilen DAĞITILMIŞ dönem mühürlüdür; FAILED/SKIPPED/IN_PROGRESS mühür değildir.
    if (d.status.startsWith('COMPLETED')) {
      muhurAni.set(`${d.periodType}|${d.periodStart.toISOString()}`, d.processedAt);
    }
  }

  const sonuc: SealedRankEntry[] = [];
  for (const k of kapananlar) {
    const sira = await lfaSira(userId, k.periodType, k.periodStart);
    if (!sira) continue; // satır aynı sorguda bulundu; yarış hâlinde sessizce atla, uydurma
    const an = muhurAni.get(`${k.periodType}|${k.periodStart.toISOString()}`);
    sonuc.push({
      periodType: k.periodType,
      periodStart: k.periodStart.toISOString(),
      rank: sira.rank,
      score: String(sira.score),
      sealedAt: an ? an.toISOString() : null,
    });
  }
  return sonuc;
}

async function getLfaPastBestRanks(
  userId: string,
  periodType: LeaderboardPeriodType,
): Promise<PeriodBestRanks> {
  const { periodStart: currentPeriodStart } = resolveCurrentPeriod(periodType);

  const pastRecords = await prisma.lfaLeaderboard.findMany({
    where: {
      userId,
      periodType,
      periodStart: { lt: currentPeriodStart },
    },
    orderBy: { bestScore: 'desc' },
    take: 10,
  });

  if (pastRecords.length === 0) {
    return { periodType, bestRanks: [] };
  }

  const ranksWithData = await Promise.all(
    pastRecords.map(async record => {
      const betterCount = await prisma.lfaLeaderboard.count({
        where: {
          periodType,
          periodStart: record.periodStart,
          OR: [
            { bestScore: { gt: record.bestScore } },
            {
              bestScore: record.bestScore,
              bestScoredAt: { lt: record.bestScoredAt ?? new Date() },
            },
          ],
        },
      });

      return {
        periodStart: record.periodStart.toISOString(),
        rank: betterCount + 1,
        score: record.bestScore.toString(),
      };
    }),
  );

  const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);

  return { periodType, bestRanks };
}

async function getLfaAllTimeRankInfo(userId: string): Promise<AllTimeRankInfo> {
  const { periodStart } = resolveCurrentPeriod('ALL_TIME');

  const userRecord = await prisma.lfaLeaderboard.findUnique({
    where: {
      userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
    },
  });

  if (!userRecord) {
    return { periodType: 'ALL_TIME', rank: null, score: null };
  }

  const betterCount = await prisma.lfaLeaderboard.count({
    where: {
      periodType: 'ALL_TIME',
      periodStart,
      OR: [
        { bestScore: { gt: userRecord.bestScore } },
        {
          bestScore: userRecord.bestScore,
          bestScoredAt: { lt: userRecord.bestScoredAt ?? new Date() },
        },
      ],
    },
  });

  return {
    periodType: 'ALL_TIME',
    rank: betterCount + 1,
    score: userRecord.bestScore.toString(),
  };
}

/* ---------------- MERGEFALL STATISTICS ---------------- */

async function getMergefallUserStatistics(userId: string): Promise<UserLeaderboardStatistics> {
  const [daily, weekly, monthly, allTime] = await Promise.all([
    getMergefallPastBestRanks(userId, 'DAILY'),
    getMergefallPastBestRanks(userId, 'WEEKLY'),
    getMergefallPastBestRanks(userId, 'MONTHLY'),
    getMergefallAllTimeRankInfo(userId),
  ]);

  return { daily, weekly, monthly, allTime };
}

async function getMergefallPastBestRanks(
  userId: string,
  periodType: LeaderboardPeriodType,
): Promise<PeriodBestRanks> {
  const { periodStart: currentPeriodStart } = resolveCurrentPeriod(periodType);

  const pastRecords = await prisma.mergefallLeaderboard.findMany({
    where: {
      userId,
      periodType,
      periodStart: { lt: currentPeriodStart },
    },
    orderBy: { bestScore: 'desc' },
    take: 10,
  });

  if (pastRecords.length === 0) {
    return { periodType, bestRanks: [] };
  }

  const ranksWithData = await Promise.all(
    pastRecords.map(async record => {
      const betterCount = await prisma.mergefallLeaderboard.count({
        where: {
          periodType,
          periodStart: record.periodStart,
          OR: [
            { bestScore: { gt: record.bestScore } },
            {
              bestScore: record.bestScore,
              bestFinishedAt: { lt: record.bestFinishedAt ?? new Date() },
            },
          ],
        },
      });

      return {
        periodStart: record.periodStart.toISOString(),
        rank: betterCount + 1,
        score: record.bestScore.toString(),
      };
    }),
  );

  const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);

  return { periodType, bestRanks };
}

async function getMergefallAllTimeRankInfo(userId: string): Promise<AllTimeRankInfo> {
  const { periodStart } = resolveCurrentPeriod('ALL_TIME');

  const userRecord = await prisma.mergefallLeaderboard.findUnique({
    where: {
      userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
    },
  });

  if (!userRecord) {
    return { periodType: 'ALL_TIME', rank: null, score: null };
  }

  const betterCount = await prisma.mergefallLeaderboard.count({
    where: {
      periodType: 'ALL_TIME',
      periodStart,
      OR: [
        { bestScore: { gt: userRecord.bestScore } },
        {
          bestScore: userRecord.bestScore,
          bestFinishedAt: { lt: userRecord.bestFinishedAt ?? new Date() },
        },
      ],
    },
  });

  return {
    periodType: 'ALL_TIME',
    rank: betterCount + 1,
    score: userRecord.bestScore.toString(),
  };
}

/* ---------------- MINERIFT STATISTICS ---------------- */

async function getMineriftUserStatistics(userId: string): Promise<UserLeaderboardStatistics> {
  const [daily, weekly, monthly, allTime] = await Promise.all([
    getMineriftPastBestRanks(userId, 'DAILY'),
    getMineriftPastBestRanks(userId, 'WEEKLY'),
    getMineriftPastBestRanks(userId, 'MONTHLY'),
    getMineriftAllTimeRankInfo(userId),
  ]);

  return { daily, weekly, monthly, allTime };
}

async function getMineriftPastBestRanks(
  userId: string,
  periodType: LeaderboardPeriodType,
): Promise<PeriodBestRanks> {
  const { periodStart: currentPeriodStart } = resolveCurrentPeriod(periodType);

  // Minerift'te düşük skor daha iyi (ms cinsinden süre)
  const pastRecords = await prisma.mineriftLeaderboard.findMany({
    where: {
      userId,
      periodType,
      periodStart: { lt: currentPeriodStart },
    },
    orderBy: { bestScoreMs: 'asc' },
    take: 10,
  });

  if (pastRecords.length === 0) {
    return { periodType, bestRanks: [] };
  }

  const ranksWithData = await Promise.all(
    pastRecords.map(async record => {
      const betterCount = await prisma.mineriftLeaderboard.count({
        where: {
          periodType,
          periodStart: record.periodStart,
          OR: [
            { bestScoreMs: { lt: record.bestScoreMs } },
            {
              bestScoreMs: record.bestScoreMs,
              bestScoredAt: { lt: record.bestScoredAt },
            },
          ],
        },
      });

      return {
        periodStart: record.periodStart.toISOString(),
        rank: betterCount + 1,
        score: record.bestScoreMs.toString(),
      };
    }),
  );

  const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);

  return { periodType, bestRanks };
}

async function getMineriftAllTimeRankInfo(userId: string): Promise<AllTimeRankInfo> {
  const { periodStart } = resolveCurrentPeriod('ALL_TIME');

  const userRecord = await prisma.mineriftLeaderboard.findUnique({
    where: {
      userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
    },
  });

  if (!userRecord) {
    return { periodType: 'ALL_TIME', rank: null, score: null };
  }

  const betterCount = await prisma.mineriftLeaderboard.count({
    where: {
      periodType: 'ALL_TIME',
      periodStart,
      OR: [
        { bestScoreMs: { lt: userRecord.bestScoreMs } },
        {
          bestScoreMs: userRecord.bestScoreMs,
          bestScoredAt: { lt: userRecord.bestScoredAt },
        },
      ],
    },
  });

  return {
    periodType: 'ALL_TIME',
    rank: betterCount + 1,
    score: userRecord.bestScoreMs.toString(),
  };
}

/* ---------------- FIGHT ARENA STATISTICS ---------------- */

async function getFightArenaUserStatistics(userId: string): Promise<UserLeaderboardStatistics> {
  const [daily, weekly, monthly, allTime] = await Promise.all([
    getFightArenaPastBestRanks(userId, 'DAILY'),
    getFightArenaPastBestRanks(userId, 'WEEKLY'),
    getFightArenaPastBestRanks(userId, 'MONTHLY'),
    getFightArenaAllTimeRankInfo(userId),
  ]);

  return { daily, weekly, monthly, allTime };
}

async function getFightArenaPastBestRanks(
  userId: string,
  periodType: LeaderboardPeriodType,
): Promise<PeriodBestRanks> {
  const { periodStart: currentPeriodStart } = resolveCurrentPeriod(periodType);

  const pastRecords = await prisma.fightArenaLeaderboard.findMany({
    where: {
      userId,
      periodType,
      periodStart: { lt: currentPeriodStart },
    },
    orderBy: [{ winRate: 'desc' }, { matches: 'desc' }],
    take: 10,
  });

  if (pastRecords.length === 0) {
    return { periodType, bestRanks: [] };
  }

  const ranksWithData = await Promise.all(
    pastRecords.map(async record => {
      const betterCount = await prisma.fightArenaLeaderboard.count({
        where: {
          periodType,
          periodStart: record.periodStart,
          OR: [
            { winRate: { gt: record.winRate } },
            {
              winRate: record.winRate,
              matches: { gt: record.matches },
            },
            {
              winRate: record.winRate,
              matches: record.matches,
              lastMatchAt: { lt: record.lastMatchAt ?? new Date() },
            },
          ],
        },
      });

      return {
        periodStart: record.periodStart.toISOString(),
        rank: betterCount + 1,
        score: record.winRate.toString(),
      };
    }),
  );

  const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);

  return { periodType, bestRanks };
}

async function getFightArenaAllTimeRankInfo(userId: string): Promise<AllTimeRankInfo> {
  const { periodStart } = resolveCurrentPeriod('ALL_TIME');

  const userRecord = await prisma.fightArenaLeaderboard.findUnique({
    where: {
      userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
    },
  });

  if (!userRecord) {
    return { periodType: 'ALL_TIME', rank: null, score: null };
  }

  const betterCount = await prisma.fightArenaLeaderboard.count({
    where: {
      periodType: 'ALL_TIME',
      periodStart,
      OR: [
        { winRate: { gt: userRecord.winRate } },
        {
          winRate: userRecord.winRate,
          matches: { gt: userRecord.matches },
        },
        {
          winRate: userRecord.winRate,
          matches: userRecord.matches,
          lastMatchAt: { lt: userRecord.lastMatchAt ?? new Date() },
        },
      ],
    },
  });

  return {
    periodType: 'ALL_TIME',
    rank: betterCount + 1,
    score: userRecord.winRate.toString(),
  };
}

/* ---------------- MARKET STATISTICS ---------------- */

async function getMarketUserStatistics(userId: string): Promise<UserLeaderboardStatistics> {
  const [daily, weekly, monthly, allTime] = await Promise.all([
    getMarketPastBestRanks(userId, 'DAILY'),
    getMarketPastBestRanks(userId, 'WEEKLY'),
    getMarketPastBestRanks(userId, 'MONTHLY'),
    getMarketAllTimeRankInfo(userId),
  ]);

  return { daily, weekly, monthly, allTime };
}

async function getMarketPastBestRanks(
  userId: string,
  periodType: LeaderboardPeriodType,
): Promise<PeriodBestRanks> {
  const { periodStart: currentPeriodStart } = resolveCurrentPeriod(periodType);

  const pastRecords = await prisma.marketLeaderboard.findMany({
    where: {
      userId,
      periodType,
      periodStart: { lt: currentPeriodStart },
    },
    orderBy: [{ avgPnlPercent: 'desc' }, { positionsCount: 'desc' }],
    take: 10,
  });

  if (pastRecords.length === 0) {
    return { periodType, bestRanks: [] };
  }

  const ranksWithData = await Promise.all(
    pastRecords.map(async record => {
      const betterCount = await prisma.marketLeaderboard.count({
        where: {
          periodType,
          periodStart: record.periodStart,
          OR: [
            { avgPnlPercent: { gt: record.avgPnlPercent } },
            {
              avgPnlPercent: record.avgPnlPercent,
              positionsCount: { gt: record.positionsCount },
            },
            {
              avgPnlPercent: record.avgPnlPercent,
              positionsCount: record.positionsCount,
              lastPositionClosedAt: { lt: record.lastPositionClosedAt ?? new Date() },
            },
          ],
        },
      });

      return {
        periodStart: record.periodStart.toISOString(),
        rank: betterCount + 1,
        score: record.avgPnlPercent.toString(),
      };
    }),
  );

  const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);

  return { periodType, bestRanks };
}

async function getMarketAllTimeRankInfo(userId: string): Promise<AllTimeRankInfo> {
  const { periodStart } = resolveCurrentPeriod('ALL_TIME');

  const userRecord = await prisma.marketLeaderboard.findUnique({
    where: {
      userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
    },
  });

  if (!userRecord) {
    return { periodType: 'ALL_TIME', rank: null, score: null };
  }

  const betterCount = await prisma.marketLeaderboard.count({
    where: {
      periodType: 'ALL_TIME',
      periodStart,
      OR: [
        { avgPnlPercent: { gt: userRecord.avgPnlPercent } },
        {
          avgPnlPercent: userRecord.avgPnlPercent,
          positionsCount: { gt: userRecord.positionsCount },
        },
        {
          avgPnlPercent: userRecord.avgPnlPercent,
          positionsCount: userRecord.positionsCount,
          lastPositionClosedAt: { lt: userRecord.lastPositionClosedAt ?? new Date() },
        },
      ],
    },
  });

  return {
    periodType: 'ALL_TIME',
    rank: betterCount + 1,
    score: userRecord.avgPnlPercent.toString(),
  };
}
