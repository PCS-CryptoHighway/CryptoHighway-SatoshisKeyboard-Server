import prisma from '../../core/config/db';
import { depositFunds } from '../memoryCore/memoryCore.service';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';

export const click = async (userId: string) => {
  try {
    await prisma.$transaction(async tx => {
      await depositFunds(tx, {
        userId,
        amount: 1,
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Click');
  }
};
