import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import {
  createLeaderboardConfigCommandSchema,
  updateLeaderboardConfigCommandSchema,
} from './leaderboard.config.schema';
import { ensurePermission } from '../../../core/services/permission.service';
import prisma, { Tx } from '../../../core/config/db';
import { LeaderboardSourceType, PositionMode } from '@prisma/client';

export const createLeaderboardConfig = async (data: unknown) => {
  try {
    ensurePermission('leaderboardConfig/CREATE', { allowRoles: ['ADMIN'] });
    const payload = validate(createLeaderboardConfigCommandSchema, data);
    if (payload.sourceType === LeaderboardSourceType.GAME) {
      if (!payload.gameId || payload.positionMode)
        throw new HttpError(400, 'GAME source type only requires game ID');
    } else {
      if (!payload.positionMode || payload.gameId)
        throw new HttpError(400, 'POSITION source type only requires position mode');
    }
    const result = await prisma.leaderboardConfig.create({
      data: payload,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};

export const updateLeaderboardConfig = async (data: unknown) => {
  try {
    ensurePermission('leaderboardConfig/UPDATE', { allowRoles: ['ADMIN'] });
    const payload = validate(updateLeaderboardConfigCommandSchema, data);
    if (payload.sourceType === LeaderboardSourceType.GAME) {
      if (!payload.gameId || payload.positionMode)
        throw new HttpError(400, 'GAME source type only requires game ID');
    } else {
      if (!payload.positionMode || payload.gameId)
        throw new HttpError(400, 'POSITION source type only requires position mode');
    }
    const result = await prisma.leaderboardConfig.update({
      where: { name: payload.name },
      data: payload,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};

export const deleteLeaderboardConfig = async (name: string) => {
  try {
    ensurePermission('leaderboardConfig/DELETE', { allowRoles: ['ADMIN'] });
    await prisma.leaderboardConfig.delete({
      where: { name },
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};

export const findByGameId = async (gameId: string, tx: Tx = prisma) => {
  try {
    const result = await tx.leaderboardConfig.findUnique({
      where: { gameId },
    });
    if (!result) throw new HttpError(404, `Leaderboard config with gameId: ${gameId} not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};

export const findByName = async (name: string, tx: Tx = prisma) => {
  try {
    const result = await tx.leaderboardConfig.findUnique({
      where: { name },
    });
    if (!result) throw new HttpError(404, `Leaderboard config with name: ${name} not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};

export const findByPositionMode = async (positionMode: PositionMode, tx: Tx = prisma) => {
  try {
    const result = await tx.leaderboardConfig.findUnique({
      where: { positionMode },
    });
    if (!result)
      throw new HttpError(404, `Leaderboard config with positionMode: ${positionMode} not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};

export const findAll = async (tx: Tx = prisma) => {
  try {
    const result = await tx.leaderboardConfig.findMany({
      orderBy: { name: 'asc' },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};
