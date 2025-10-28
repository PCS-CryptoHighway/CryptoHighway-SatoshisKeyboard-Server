import {
  LeaderboardPeriod,
  LeaderboardScore,
  LeaderboardStrategy,
  PositionMode,
  Prisma,
} from '@prisma/client';
import { Tx, TxOnly } from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import {
  getStartsOfAllTime,
  getStartsOfDay,
  getStartsOfMonth,
  getStartsOfWeek,
} from '../../../utils/time';
import { validate } from '../../../utils/validate';
import { applyLeaderboardScorePayloadSchema, Details } from './leaderboard.score.schema';
import prisma from '../../../core/config/db';
import { findByGameId, findByPositionMode } from '../config/leaderboard.config.service';
import { Decimal } from '@prisma/client/runtime/library';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/order-by';
import logger from '../../../core/config/logger';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import {
  LEADERBOARD_SCORE_CURSOR_DEFAULTS,
  LEADERBOARD_SCORE_SORT_CFG,
} from './leaderboard.score.config';
import { buildWhere } from '../../../utils/filter-parser';

export const applyLeaderboardScore = async (data: unknown) => {
  try {
    const payload = validate(applyLeaderboardScorePayloadSchema, data);
    const { userId, businessTimestamp, details } = payload;
    const periodDateTime = new Date(businessTimestamp);
    const periods = getPeriods(periodDateTime);
    await prisma.$transaction(async tx => {
      const config = await findConfig(details, tx);
      for (const entry of periods) {
        const { period, ts } = entry;
        const current = await tx.leaderboardScore.findUnique({
          where: {
            userId_leaderboardId_period_periodTimestamp: {
              userId,
              leaderboardId: config.id,
              period,
              periodTimestamp: ts,
            },
          },
        });
        if (current) {
          const updatedData = prepareUpdateData(current, details, config.strategy);
          if (updatedData) {
            await tx.leaderboardScore.update({
              where: { id: current.id },
              data: updatedData,
            });
          }
        } else {
          const initialData = prepareInitialScoreData(details, config.strategy);
          await tx.leaderboardScore.create({
            data: {
              userId,
              leaderboardId: config.id,
              period,
              periodTimestamp: ts,
              ...initialData,
            },
          });
        }
      }
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardScore');
  }
};

const getPeriods = (periodDateTime: Date) => [
  {
    period: LeaderboardPeriod.DAILY,
    ts: getStartsOfDay(periodDateTime),
  },
  {
    period: LeaderboardPeriod.WEEKLY,
    ts: getStartsOfWeek(periodDateTime),
  },
  {
    period: LeaderboardPeriod.MONTHLY,
    ts: getStartsOfMonth(periodDateTime),
  },
  {
    period: LeaderboardPeriod.ALL_TIME,
    ts: getStartsOfAllTime(),
  },
];

const findConfig = async (payload: Details, tx: TxOnly) => {
  if (payload.kind === 'GAME_SCORE' || payload.kind === 'GAME_MATCH') {
    return await findByGameId(payload.gameId, tx);
  }
  if (payload.kind === 'POSITION_PNL') {
    return await findByPositionMode(payload.positionMode, tx);
  }
  throw new HttpError(400, 'Game ID veya position mode gereklidir');
};

const prepareUpdateData = (
  current: LeaderboardScore,
  details: Details,
  strategy: LeaderboardStrategy,
) => {
  let updateData: Prisma.LeaderboardScoreUpdateInput = {};
  if (strategy === 'BEST') {
    const newScore = new Decimal(details.kind === 'GAME_SCORE' ? details.score : 0);
    updateData = {
      score: newScore.gt(current.score) ? newScore : current.score,
    };
  } else if (strategy === 'AVG') {
    const { numerator, denominator } = getAvgValue(details);
    const totalNumerator = (current.avg_numerator ?? new Decimal(0)).add(numerator);
    const totalDenominator = (current.avg_denominator ?? new Decimal(0)).add(denominator);
    const finalScore = totalDenominator.equals(0)
      ? new Decimal(0)
      : totalNumerator.div(totalDenominator).times(100);
    updateData = {
      score: finalScore,
      avg_numerator: totalNumerator,
      avg_denominator: totalDenominator,
    };
  }
  return updateData;
};

const getAvgValue = (payload: Details) => {
  if (payload.kind === 'POSITION_PNL') {
    return {
      numerator: new Decimal(payload.pnl ?? 0),
      denominator: new Decimal(payload.margin ?? 0),
    };
  }
  if (payload.kind === 'GAME_MATCH') {
    return {
      numerator: new Decimal(payload.didWin ? 1 : 0),
      denominator: new Decimal(1),
    };
  }
  throw new HttpError(400, 'Invalid AVG data source');
};

const prepareInitialScoreData = (details: Details, strategy: LeaderboardStrategy) => {
  let score = new Decimal(0);
  let avg_numerator: Decimal | undefined = undefined;
  let avg_denominator: Decimal | undefined = undefined;
  if (strategy === 'BEST') {
    if (details.kind === 'GAME_SCORE') {
      score = new Decimal(details.score);
    }
  } else if (strategy === 'AVG') {
    const { numerator, denominator } = getAvgValue(details);
    score = denominator.equals(0) ? new Decimal(0) : numerator.div(denominator).times(100);
    avg_numerator = numerator;
    avg_denominator = denominator;
  }
  return {
    score,
    avg_numerator,
    avg_denominator,
  };
};

export const listLeaderboardScore = async (req: ListItemRequest) => {
  const { cursor, limit, sort, query } = req.query;
  try {
    logger.debug('leaderboardScore.list.start', { cursor, limit, sort, query });
    const baseWhere = buildWhere({
      query,
    });
    const orderByRaw = buildOrderBy(
      sort,
      LEADERBOARD_SCORE_SORT_CFG,
      LEADERBOARD_SCORE_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.leaderboardScore.findMany,
      sortCfg: LEADERBOARD_SCORE_SORT_CFG,
      cursorDefaults: LEADERBOARD_SCORE_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('leaderboardScore.list.success', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};
