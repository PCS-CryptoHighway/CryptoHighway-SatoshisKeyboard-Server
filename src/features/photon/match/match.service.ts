import { HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { createMatchCommandSchema, finishMatchAndSubmitScoreCommandSchema } from './match.schema';
import { MatchStatus, RoomStatus } from '@prisma/client';

export const createMatch = async (cmd: unknown) => {
  try {
    const data = validate(createMatchCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const match = await tx.match.create({
        data: {
          roomId: data.roomId,
        },
        select: {
          id: true,
          roomId: true,
          status: true,
          createdAt: true,
        },
      });
      await tx.room.update({
        where: { id: data.roomId },
        data: {
          status: RoomStatus.RUNNING,
        },
      });
      return match;
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const finishMatchAndSubmitScore = async (cmd: unknown) => {
  try {
    const data = validate(finishMatchAndSubmitScoreCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const match = await tx.match.update({
        where: { id: data.matchId },
        data: {
          score: data.score,
          status: MatchStatus.FINISHED,
          finishedAt: new Date(),
          reward: data.reward,
        },
      });
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Match');
  }
};
