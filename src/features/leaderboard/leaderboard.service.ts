import { ListItemRequest } from '../../core/types/schema';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import { LeaderboardPeriodType } from '@prisma/client';
import { buildWhere } from '../../utils/filter-parser';
import { buildOrderBy } from '../../utils/order-by';
import {
  MINERIFT_LEADERBOARD_CURSOR_DEFAULTS,
  MINERIFT_LEADERBOARD_SORT_CFG,
  FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS,
  FIGHT_ARENA_LEADERBOARD_SORT_CFG,
  MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS,
  MERGEFALL_LEADERBOARD_SORT_CFG,
  MARKET_LEADERBOARD_CURSOR_DEFAULTS,
  MARKET_LEADERBOARD_SORT_CFG,
  LFA_LEADERBOARD_CURSOR_DEFAULTS,
  LFA_LEADERBOARD_SORT_CFG,
} from './leaderboard.config';
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { Prisma } from '@prisma/client';
import {
  LeaderboardListView,
  LeaderboardEntry,
  PeriodBestRanks,
  AllTimeRankInfo,
  UserLeaderboardSummary,
  UserPastRankEntry,
} from './leaderboard.types';
import prisma from '../../core/config/db';
import { hasRole } from '../../core/services/permission.service';
import { resolveCurrentPeriod } from '../../utils/time';
import { getUsdWalletLeaderboard } from '../wallet/wallet.service';

export const getLeaderboard = async (title: string, req: ListItemRequest) => {
  try {
    switch (title) {
      case 'minerift':
        return getMineriftLeaderboard(req);
      case 'fightarena':
        return getFightArenaLeaderboard(req);
      case 'mergefall':
        return getMergefallLeaderboard(req);
      case 'market':
        return getMarketLeaderboard(req);
      case 'wallet':
        return getWalletLeaderboard(req);
      case 'lfa':
        return getLfaLeaderboard(req);
      default:
        throw new HttpError(400, 'Invalid leaderboard title');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getMineriftLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('mineriftLeaderboard.get.start', { cursor, limit, query });
    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);

    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere = {
      periodType,
      periodStart,
      ...whereFilters,
    };
    const orderByRaw = buildOrderBy(
      undefined,
      MINERIFT_LEADERBOARD_SORT_CFG,
      MINERIFT_LEADERBOARD_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.MineriftLeaderboardWhereInput,
      Prisma.MineriftLeaderboardGetPayload<{
        include: { user: true };
      }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.mineriftLeaderboard.findMany({
          ...(args as Prisma.MineriftLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: MINERIFT_LEADERBOARD_SORT_CFG,
      cursorDefaults: MINERIFT_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.bestScoreMs.toString(),
      }),
    });
    logger.info('mineriftLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getFightArenaLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('fightArenaLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.FightArenaLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      FIGHT_ARENA_LEADERBOARD_SORT_CFG,
      FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.FightArenaLeaderboardWhereInput,
      Prisma.FightArenaLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.fightArenaLeaderboard.findMany({
          ...(args as Prisma.FightArenaLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: FIGHT_ARENA_LEADERBOARD_SORT_CFG,
      cursorDefaults: FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        // winRate'i decimal olarak saklıyorsun; .toString UI'da formatlamak için yeterli
        score: row.winRate.toString(), // örn: "58.6723" → UI'da "%58.67" yaparsın
      }),
    });

    logger.info('fightArenaLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getMergefallLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('mergefallLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.MergefallLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      MERGEFALL_LEADERBOARD_SORT_CFG,
      MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.MergefallLeaderboardWhereInput,
      Prisma.MergefallLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.mergefallLeaderboard.findMany({
          ...(args as Prisma.MergefallLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: MERGEFALL_LEADERBOARD_SORT_CFG,
      cursorDefaults: MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.bestScore.toString(), // Örn: "12840"
      }),
    });

    logger.info('mergefallLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getMarketLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('marketLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.MarketLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      MARKET_LEADERBOARD_SORT_CFG,
      MARKET_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.MarketLeaderboardWhereInput,
      Prisma.MarketLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.marketLeaderboard.findMany({
          ...(args as Prisma.MarketLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: MARKET_LEADERBOARD_SORT_CFG,
      cursorDefaults: MARKET_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        // avgPnlPercent da Decimal, string döndürmek en güvenlisi
        score: row.avgPnlPercent.toString(), // UI'da "%123.45" formatı verebilirsin
      }),
    });

    logger.info('marketLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getWalletLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('walletLeaderboard.get.start', { cursor, limit, query });
    const result = await getUsdWalletLeaderboard({ cursor, limit });
    logger.info('walletLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getLfaLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('lfaLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.LfaLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      LFA_LEADERBOARD_SORT_CFG,
      LFA_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.LfaLeaderboardWhereInput,
      Prisma.LfaLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.lfaLeaderboard.findMany({
          ...(args as Prisma.LfaLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: LFA_LEADERBOARD_SORT_CFG,
      cursorDefaults: LFA_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.bestScore.toString(),
      }),
    });

    logger.info('lfaLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

function extractPeriodFromQuery(queryParam: string | string[] | undefined): {
  periodType: LeaderboardPeriodType;
  periodQueryRest: string[]; // diğer query'ler
} {
  const queries = Array.isArray(queryParam) ? queryParam : queryParam ? [queryParam] : [];

  let periodType: LeaderboardPeriodType = 'ALL_TIME';
  const periodQueryRest: string[] = [];

  for (const q of queries) {
    // "periodType==DAILY" yakalar
    if (q.startsWith('periodType==')) {
      const val = q.split('==')[1]?.toUpperCase();

      switch (val) {
        case 'DAILY':
          periodType = 'DAILY';
          break;
        case 'WEEKLY':
          periodType = 'WEEKLY';
          break;
        case 'MONTHLY':
          periodType = 'MONTHLY';
          break;
        case 'ALL_TIME':
          periodType = 'ALL_TIME';
          break;
        default:
          periodType = 'ALL_TIME';
      }

      continue; // bu item periodType olduğu için normal filtreye eklenmiyor
    }

    // Diğer tüm query item'ları bu listeye dâhil
    periodQueryRest.push(q);
  }

  return { periodType, periodQueryRest };
}

/* ========== USER LEADERBOARD SUMMARY ========== */

export const getUserLeaderboardSummary = async (
  title: string,
  userId: string,
): Promise<UserLeaderboardSummary> => {
  try {
    switch (title) {
      case 'lfa':
        return getLfaUserSummary(userId);
      case 'mergefall':
        return getMergefallUserSummary(userId);
      case 'minerift':
        return getMineriftUserSummary(userId);
      case 'fightarena':
        return getFightArenaUserSummary(userId);
      case 'market':
        return getMarketUserSummary(userId);
      default:
        throw new HttpError(400, 'Invalid leaderboard title');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

/* ---------------- LFA USER SUMMARY ---------------- */

async function getLfaUserSummary(userId: string): Promise<UserLeaderboardSummary> {
  const [daily, weekly, monthly, allTime] = await Promise.all([
    getLfaPastBestRanks(userId, 'DAILY'),
    getLfaPastBestRanks(userId, 'WEEKLY'),
    getLfaPastBestRanks(userId, 'MONTHLY'),
    getLfaAllTimeRankInfo(userId),
  ]);

  return { daily, weekly, monthly, allTime };
}

async function getLfaPastBestRanks(
  userId: string,
  periodType: LeaderboardPeriodType,
): Promise<PeriodBestRanks> {
  const { periodStart: currentPeriodStart } = resolveCurrentPeriod(periodType);

  // Kullanıcının geçmiş periyotlardaki kayıtlarını al (mevcut periyot hariç)
  const pastRecords = await prisma.lfaLeaderboard.findMany({
    where: {
      userId,
      periodType,
      periodStart: { lt: currentPeriodStart },
    },
    orderBy: { bestScore: 'desc' },
    take: 10, // En iyi 10 score'u al, sonra rank hesapla
  });

  if (pastRecords.length === 0) {
    return { periodType, bestRanks: [] };
  }

  // Her kayıt için rank hesapla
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

  // Rank'a göre sırala ve en iyi 3'ü al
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

/* ---------------- MERGEFALL USER SUMMARY ---------------- */

async function getMergefallUserSummary(userId: string): Promise<UserLeaderboardSummary> {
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

/* ---------------- MINERIFT USER SUMMARY ---------------- */

async function getMineriftUserSummary(userId: string): Promise<UserLeaderboardSummary> {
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
    orderBy: { bestScoreMs: 'asc' }, // Düşük ms daha iyi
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

/* ---------------- FIGHT ARENA USER SUMMARY ---------------- */

async function getFightArenaUserSummary(userId: string): Promise<UserLeaderboardSummary> {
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

/* ---------------- MARKET USER SUMMARY ---------------- */

async function getMarketUserSummary(userId: string): Promise<UserLeaderboardSummary> {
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
