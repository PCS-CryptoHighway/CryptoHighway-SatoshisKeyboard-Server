import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { validate } from '../../utils/validate';
import { createWalletCommandSchema, updateWalletCommandSchema } from './wallet.schema';
import { CreateWalletCommand, UpdateWalletCommand } from './wallet.types';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { isValidSolanaAddress } from '../../utils/isValidSolanaAddress';
import eventBus from '../../core/config/eventBus';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { Wallet } from '@prisma/client';
import { ListResult, PageResult } from '../../core/rest/result';

/** Cüzdan oluşturma use-case'i. */
export const createWallet = async (data: CreateWalletCommand) => {
  try {
    validate(createWalletCommandSchema, data);
    if (data.solanaWalletAddress && !isValidSolanaAddress(data.solanaWalletAddress)) {
      throw new HttpError(400, 'Solana address is not valid');
    }
    const existingWallet = await prisma.wallet.findUnique({
      where: {
        userId: data.userId,
      },
    });

    if (existingWallet) {
      logger.info(`Wallet for UserID ${data.userId} already exists. Creation skipped.`);
      return;
    }
    const result = await prisma.wallet.create({
      data: {
        ...data,
      },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

eventBus.on('UserCreated', async event => {
  try {
    await createWallet({
      userId: event.userId,
      usdBalance: 0,
      pcsBalance: 0,
      solanaWalletAddress: '',
    });
    logger.info(`[WalletEvent] Wallet has been created succesfully! UserID: ${event.userId}`);
  } catch (err) {
    logger.error('[WalletEvent] Creating Wallet Error:', err);
  }
});

export const updateWallet = async (data: UpdateWalletCommand) => {
  try {
    validate(updateWalletCommandSchema, data);
    if (data.solanaWalletAddress && !isValidSolanaAddress(data.solanaWalletAddress))
      throw new HttpError(404, 'Solana address is not valid');
    const { id, ...updateData } = data;
    const result = await prisma.wallet.update({
      where: { id },
      data: {
        ...updateData,
      },
    });
    logger.info('WALLET Updated -> ', result);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Cüzdan silme use-case'i. */
export const deleteWallet = async (id: string) => {
  try {
    const result = await prisma.wallet.delete({ where: { id } });
    logger.info('WALLET Deleted -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Tekil cüzdan sorgusu. */
export const getWallet = async (id: string) => {
  try {
    const result = await prisma.wallet.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Wallet with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

export const getWalletByUserId = async (userId: string) => {
  try {
    const result = await prisma.wallet.findUnique({
      where: { userId },
    });
    if (!result) throw new HttpError(404, `Wallet for user: ${userId} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Cüzdan listeleme. */
export const listWallet = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    const where = buildWhere({
      search,
      query,
      searchFields: [],
    });
    const orderBy = buildOrderBy(sort);
    const isPaged = page !== undefined && size !== undefined;
    const [items, totalItems] = await Promise.all([
      prisma.wallet.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.wallet.count({ where }),
    ]);

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Wallet> = {
        data: items,
        page: page!,
        size: safeSize,
        totalItems,
        totalPages,
        hasNextPage: page! < totalPages,
        hasPrevPage: page! > 1,
      };
      return pageResult;
    }

    const listResult: ListResult<Wallet> = {
      data: items,
      totalItems,
    };
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};
