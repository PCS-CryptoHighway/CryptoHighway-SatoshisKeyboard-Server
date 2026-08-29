import prisma from '../../../core/config/db';
import {
  createMergefallCommandSchema,
  CreateMergefallCommand,
  submitMergefallScoreCommandSchema,
  SubmitMergefallScoreCommand,
  finishMergefallCommandSchema,
  FinishMergefallCommand,
} from './mergefall.schema';
import { validate } from '../../../utils/validate';
import { prismaProblems } from '../../../utils/problems';
import { HttpError } from '../../../core/types/error';
import { MergefallStatus, MemoryCoreTransactionType } from '@prisma/client';
import { MERGEFALL_TIER_SCORES } from './mergefall.config';
import { getGameBySlug } from '../../game/game.service';
import { depositFunds } from '../../memoryCore/memoryCore.service';
import { leaderboardQueue } from '../../leaderboard/leaderboard.queue';
export const createMergefall = async (cmd: CreateMergefallCommand) => {
  try {
    const { userId } = validate(createMergefallCommandSchema, cmd);
    const game = await getGameBySlug('mergefall');
    const result = await prisma.$transaction(async tx => {
      const existingMergefall = await tx.mergefall.findFirst({
        where: {
          userId: userId,
          status: MergefallStatus.ACTIVE,
        },
      });
      if (existingMergefall) {
        return existingMergefall;
      }
      const mergefall = await tx.mergefall.create({
        data: {
          gameId: game.id,
          userId: userId,
        },
      });
      return mergefall;
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
};

export const submitMergefallScore = async (cmd: SubmitMergefallScoreCommand) => {
  try {
    const { mergefallId, userId, tier } = validate(submitMergefallScoreCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const mergefall = await tx.mergefall.findUnique({
        where: {
          id: mergefallId,
          status: MergefallStatus.ACTIVE,
        },
      });
      if (!mergefall) throw new HttpError(404, 'Mergefall not found');
      if (mergefall.userId !== userId)
        throw new HttpError(403, 'Forbidden: You are not the owner of this mergefall');
      const updated = await tx.mergefall.update({
        where: {
          id: mergefall.id,
        },
        data: {
          scoreSnapshot: {
            increment: MERGEFALL_TIER_SCORES[tier],
          },
        },
      });
      return updated;
    });

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
};

export const finishMergefall = async (cmd: FinishMergefallCommand) => {
  try {
    const { mergefallId, userId } = validate(finishMergefallCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const mergefall = await tx.mergefall.findUnique({
        where: {
          id: mergefallId,
          status: MergefallStatus.ACTIVE,
        },
      });
      if (!mergefall) throw new HttpError(404, 'Mergefall not found');
      if (mergefall.userId !== userId)
        throw new HttpError(403, 'Forbidden: You are not the owner of this mergefall');
      const updated = await tx.mergefall.update({
        where: { id: mergefall.id },
        data: {
          status: MergefallStatus.FINISHED,
          finishedAt: new Date(),
          score: mergefall.scoreSnapshot,
        },
      });
      await depositFunds(
        tx,
        {
          userId: userId,
          amount: updated.score,
        },
        {
          type: MemoryCoreTransactionType.REWARD,
          referenceType: 'MERGEFALL_FINISH',
          referenceId: updated.id,
          description: 'Mergefall run finished — score paid out',
        },
      );
      return updated;
    });
    await leaderboardQueue.add('entry', {
      kind: 'MERGEFALL',
      userId: result.userId,
      runId: result.id,
      finishedAt: result.finishedAt!.toISOString(),
      score: result.score,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
};
