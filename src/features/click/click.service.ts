import prisma from '../../core/config/db';
import { depositFunds } from '../wallet/wallet.service';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';

export const click = async (userId: string) => {
  try {
    await prisma.$transaction(async tx => {
      await depositFunds(tx, {
        userId,
        amount: 1,
        currency: 'USD',
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Click');
  }
};
