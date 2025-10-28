import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import {
  createLeaderboardConfigCommandSchema,
  updateLeaderboardConfigCommandSchema,
} from './leaderboard.config.schema';
import { ensurePermission } from '../../../core/services/permission.service';
import prisma, { Tx } from '../../../core/config/db';
import { PositionMode } from '@prisma/client';

export const createLeaderboardConfig = async (data: unknown) => {
  try {
    ensurePermission('leaderboardConfig/CREATE', { allowRoles: ['ADMIN'] });
    const payload = validate(createLeaderboardConfigCommandSchema, data);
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
    const result = await prisma.leaderboardConfig.update({
      where: { id: payload.id },
      data: payload,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'LeaderboardConfig');
  }
};

export const deleteLeaderboardConfig = async (id: string) => {
  try {
    ensurePermission('leaderboardConfig/DELETE', { allowRoles: ['ADMIN'] });
    await prisma.leaderboardConfig.delete({
      where: { id },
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
