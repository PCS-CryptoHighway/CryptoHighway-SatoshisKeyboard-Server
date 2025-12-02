import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import logger from '../../core/config/logger';
import { ensurePermission } from '../../core/services/permission.service';
import { createSignalCommandSchema } from './signal.schema';
import { OrderType, PositionMode, PositionSide } from '@prisma/client';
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

export const applySignal = async (userId: string) => {
  try {
    logger.info('signal.apply.start', { userId });

    await closeAllPositions(userId);

    const signal = await getCurrentSignal();

    const wallet = await getWalletByUserId(userId);

    if (!wallet || wallet.usdBalance.lte(0)) {
      throw new HttpError(400, 'Insufficient funds to apply signal');
    }

    // DÜZELTME 1: Bakiyenin tamamını değil, %99'unu baz al.
    // Bu, yuvarlama hataları ve olası fee kesintileri için tampon bölge bırakır.
    const SAFE_MULTIPLIER = 0.99;
    const totalBalance = Number(wallet.usdBalance) * SAFE_MULTIPLIER;

    const results = [];

    const toFixedFloor = (num: number, fixed: number) => {
      const re = new RegExp('^-?\\d+(?:\.\\d{0,' + (fixed || -1) + '})?');
      return num.toString().match(re)?.[0] ?? '';
    };

    for (const asset of signal.assets) {
      if (['USDT', 'USD', 'CASH'].includes(asset.symbol.toUpperCase())) {
        continue;
      }

      if (asset.percentage <= 0) continue;

      const allocationAmount = totalBalance * (asset.percentage / 100);

      let tradingSymbol = asset.symbol.toUpperCase();
      if (!tradingSymbol.endsWith('USDT')) {
        tradingSymbol += 'USDT';
      }

      try {
        const order = await createOrder({
          userId,
          symbol: tradingSymbol,
          side: PositionSide.LONG,
          type: OrderType.MARKET,
          mode: PositionMode.MARKET,
          leverage: 1,
          // DÜZELTME 2: toFixed yerine floor mantığı ve hesaplanan güvenli bakiye
          marginUsd: toFixedFloor(allocationAmount, 2),
        });
        results.push({ symbol: asset.symbol, status: 'OPENED', orderId: order.id });
      } catch (err) {
        logger.error('signal.apply.asset_failed', { symbol: asset.symbol, error: err });
        results.push({ symbol: asset.symbol, status: 'FAILED', error: err });
      }
    }

    logger.info('signal.apply.success', { userId, results });

    // Reward sistemi için SIGNAL_APPLIED event'i gönder
    sendRewardEvent({ type: 'SIGNAL_APPLIED', userId }).catch(error => {
      logger.error('signal.apply.reward.event.error', { error });
    });

    return { applied: true, results };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalApplication');
  }
};
