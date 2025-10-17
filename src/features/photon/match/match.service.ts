import { HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { createMatchCommandSchema, finishMatchAndSubmitScoreCommandSchema } from './match.schema';
import { GameCurrency, MatchStatus, RoomStatus } from '@prisma/client';
import { depositFunds } from '../../wallet/wallet.service';
import logger from '../../../core/config/logger';

export const createMatch = async (cmd: unknown) => {
  try {
    const data = validate(createMatchCommandSchema, cmd);
    logger.debug('createMatch.start', { data });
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
      const room = await tx.room.update({
        where: { id: data.roomId },
        data: {
          status: RoomStatus.RUNNING,
        },
      });
      if (data.hostId !== room.hostId) {
        throw new HttpError(403, 'You are not the host of this room.');
      }
      return match;
    });
    logger.info('createMatch.end', { result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const finishMatchAndSubmitScore = async (cmd: unknown) => {
  try {
    const data = validate(finishMatchAndSubmitScoreCommandSchema, cmd);
    logger.debug('finishMatchAndSubmitScore.start', { data });
    const result = await prisma.$transaction(async tx => {
      const match = await tx.match.update({
        where: { id: data.matchId },
        data: {
          score: data.score,
          status: MatchStatus.FINISHED,
          finishedAt: new Date(),
          reward: data.reward,
        },
        select: {
          id: true,
          roomId: true,
          status: true,
          createdAt: true,
          finishedAt: true,
          score: true,
          reward: true,
          room: {
            select: {
              players: {
                select: {
                  userId: true,
                },
              },
            },
          },
        },
      });
      const room = await tx.room.update({
        where: { id: match.roomId },
        data: {
          status: RoomStatus.FINISHED,
        },
      });
      if (data.hostId !== room.hostId) {
        throw new HttpError(403, 'You are not the host of this room.');
      }
      for (const player of match.room.players) {
        await depositFunds(tx, {
          userId: player.userId,
          currency: GameCurrency.USD,
          amount: match.reward,
        });
      }
      return match;
    });
    logger.info('finishMatchAndSubmitScore.end', { result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Match');
  }
};
