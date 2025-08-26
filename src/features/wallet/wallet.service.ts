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
    logger.debug('wallet.create.start', { userId: data?.userId });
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
      logger.info('wallet.create.exists', { userId: data.userId });
      return existingWallet;
    }
    const result = await prisma.wallet.create({
      data: {
        ...data,
      },
    });
    logger.info('wallet.create.success', { walletId: result.id, userId: result.userId });
    return result;
  } catch (error) {
    logger.error('wallet.create.failed', { error, userId: data?.userId });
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
    logger.debug('wallet.update.start', { id: data?.id });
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
    logger.info('wallet.update.success', { walletId: result.id });
    return result;
  } catch (error) {
    logger.error('wallet.update.failed', { error, id: data?.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Cüzdan silme use-case'i. */
export const deleteWallet = async (id: string) => {
  try {
    logger.debug('wallet.delete.start', { id });
    const result = await prisma.wallet.delete({ where: { id } });
    logger.info('wallet.delete.success', { walletId: result.id });
  } catch (error) {
    logger.error('wallet.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Tekil cüzdan sorgusu. */
export const getWallet = async (id: string) => {
  try {
    logger.debug('wallet.get.start', { id });
    const result = await prisma.wallet.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Wallet with id: ${id} is not found`);
    return result;
  } catch (error) {
    logger.error('wallet.get.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

export const getWalletByUserId = async (userId: string) => {
  try {
    logger.debug('wallet.get_by_user.start', { userId });
    const result = await prisma.wallet.findUnique({
      where: { userId },
    });
    if (!result) throw new HttpError(404, `Wallet for user: ${userId} is not found`);
    return result;
  } catch (error) {
    logger.error('wallet.get_by_user.failed', { error, userId });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Cüzdan listeleme. */
export const listWallet = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    logger.debug('wallet.list.start', { search, query, page, size, sort });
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
    logger.info('wallet.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    logger.error('wallet.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};
