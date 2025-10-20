import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { createPositionCommandSchema } from './position.schema';
import prisma from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import { binanceSpot } from '../binance/binance.service';
import { reserveFunds } from '../../wallet/wallet.service';
import { Decimal } from '@prisma/client/runtime/library';

export const createPosition = async (data: unknown) => {
  try {
    const parsed = validate(createPositionCommandSchema, data);
    const entryPrice = await getEntryPrice(parsed.symbol);
    const position = await prisma.$transaction(async tx => {
      await reserveFunds(tx, {
        userId: parsed.userId,
        currency: 'USD',
        amount: new Decimal(parsed.marginUsd),
      });
      const created = await tx.position.create({
        data: {
          userId: parsed.userId,
          symbol: parsed.symbol,
          side: parsed.side,
          leverage: parsed.leverage,
          entryPrice: entryPrice,
          sizeUsd: parsed.sizeUsd,
          marginUsd: parsed.marginUsd,
        },
      });
      return created;
    });
    return position;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

const getEntryPrice = async (symbol: string) => {
  const midPrice = await binanceSpot.getMidPrice(symbol);
  return midPrice;
};
