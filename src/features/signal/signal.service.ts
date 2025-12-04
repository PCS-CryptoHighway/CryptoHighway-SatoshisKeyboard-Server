import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import logger from '../../core/config/logger';
import { ensurePermission } from '../../core/services/permission.service';
import { createSignalCommandSchema } from './signal.schema';
import { OrderSource, OrderType, PositionMode, PositionSide } from '@prisma/client';
import { createOrder } from '../leverage/order/order.service';
import { closeAllPositions } from '../leverage/position/position.service';
import { getWalletByUserId } from '../wallet/wallet.service';
import { sendRewardEvent } from '../reward/reward.queue';

export const createSignal = async (data: unknown) => {
  try {
    const parsed = validate(createSignalCommandSchema, data);
    logger.debug('signal.create.start', { data: parsed });
    ensurePermission('signal/CREATE', { allowRoles: ['ADMIN'] });

    const { assets, ...signalData } = parsed;

    const result = await prisma.signal.create({
      data: {
        ...signalData,
        assets: {
          create: assets,
        },
      },
      include: {
        assets: true,
      },
    });
    logger.info('signal.create.success', { signalId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Signal');
  }
};

export const getCurrentSignal = async () => {
  try {
    ensurePermission('signal/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('signal.get.current.start');
    const result = await prisma.signal.findFirst({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        assets: true,
      },
    });
    if (!result) throw new HttpError(404, 'Signal not found');
    logger.info('signal.get.current.success', { signalId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Signal');
  }
};

const toInteger = (num: number) => {
  return Math.floor(num);
};

export const applySignal = async (userId: string) => {
  try {
    logger.info('signal.apply.start', { userId });

    await closeAllPositions(userId);

    const signal = await getCurrentSignal();

    const wallet = await getWalletByUserId(userId);

    if (!wallet || wallet.usdBalance.lte(0)) {
      throw new HttpError(400, 'Insufficient funds to apply signal');
    }

    const SAFE_MULTIPLIER = 0.95;

    const currentBalance = Number(wallet.usdBalance);

    const usableBalance = toInteger(currentBalance * SAFE_MULTIPLIER);

    const results = [];

    const totalPercentage = signal.assets.reduce((acc, curr) => acc + curr.percentage, 0);
    const normalizationFactor = totalPercentage > 0 ? 100 / Math.max(100, totalPercentage) : 0;

    for (const asset of signal.assets) {
      if (['USDT', 'USD', 'CASH'].includes(asset.symbol.toUpperCase())) {
        continue;
      }

      if (asset.percentage <= 0) continue;

      const effectivePercentage = asset.percentage * normalizationFactor;

      const rawAllocation = usableBalance * (effectivePercentage / 100);

      const finalMarginUsd = toInteger(rawAllocation);

      let tradingSymbol = asset.symbol.toUpperCase();
      if (!tradingSymbol.endsWith('USDT')) {
        tradingSymbol += 'USDT';
      }

      try {
        if (finalMarginUsd < 1) {
          continue;
        }

        const order = await createOrder({
          userId,
          symbol: tradingSymbol,
          side: PositionSide.LONG,
          type: OrderType.MARKET,
          mode: PositionMode.MARKET,
          leverage: 1,
          marginUsd: finalMarginUsd.toString(),
          source: OrderSource.SIGNAL,
        });
        results.push({ symbol: asset.symbol, status: 'OPENED', orderId: order.id });
      } catch (err) {
        logger.error('signal.apply.asset_failed', {
          symbol: asset.symbol,
          error: err,
          attemptedAmount: finalMarginUsd,
        });
        results.push({ symbol: asset.symbol, status: 'FAILED', error: err });
      }
    }

    logger.info('signal.apply.success', { userId, results });

    sendRewardEvent({ type: 'SIGNAL_APPLIED', userId }).catch(error => {
      logger.error('signal.apply.reward.event.error', { error });
    });

    return { applied: true, results };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalApplication');
  }
};

export const getSignalPositions = async (userId: string) => {
  try {
    logger.debug('signal.positions.start', { userId });
    const positions = await prisma.position.findMany({
      where: {
        userId,
        source: OrderSource.SIGNAL,
      },
      orderBy: {
        openedAt: 'desc',
      },
    });
    logger.info('signal.positions.success', { userId, count: positions.length });
    return positions;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalPositions');
  }
};
