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
import { leaderboardQueue } from '../leaderboard/leaderboard.queue';

export const claimLfa = async (cmd: unknown) => {
  try {
    const parsed = validate(lfaClaimCommandSchema, cmd);
    const { userId, combo } = parsed;
    await prisma.$transaction(async tx => {
      await depositFunds(tx, {
        userId: userId,
        amount: combo,
        currency: 'USD',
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
    const { userId, score } = parsed;

    const scoredAt = new Date();

    await leaderboardQueue.add('entry', {
      kind: 'LFA',
      userId,
      score,
      scoredAt: scoredAt.toISOString(),
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Lfa');
  }
};
