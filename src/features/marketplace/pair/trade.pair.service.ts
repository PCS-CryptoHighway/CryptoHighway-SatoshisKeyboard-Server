import { Prisma, TradePairStatus } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { ensurePermission } from '../../../core/services/permission.service';
import { TradePairView } from '../order/market.order.types';

/**
 * Aktif trade pair'leri listeler
 */
export async function listTradePairs(): Promise<{ data: TradePairView[] }> {
  try {
    logger.debug('tradePair.list.start');

    const pairs = await prisma.tradePair.findMany({
      where: { status: TradePairStatus.ACTIVE },
      include: {
        baseItem: { select: { id: true, name: true, imageUrl: true } },
        quoteItem: { select: { id: true, name: true, imageUrl: true } },
      },
      orderBy: { volume24h: 'desc' },
    });

    const data: TradePairView[] = pairs.map(pair => ({
      id: pair.id,
      baseItemId: pair.baseItemId,
      baseItemName: pair.baseItem.name,
      baseItemImageUrl: pair.baseItem.imageUrl,
      quoteAsset: pair.quoteAsset,
      quoteItemId: pair.quoteItemId,
      quoteItemName: pair.quoteItem?.name ?? null,
      quoteItemImageUrl: pair.quoteItem?.imageUrl ?? null,
      status: pair.status,
      minQuantity: pair.minQuantity,
      lastPrice: pair.lastPrice?.toString() ?? null,
      volume24h: pair.volume24h.toString(),
      priceChange24h: pair.priceChange24h.toString(),
    }));

    logger.info('tradePair.list.success', { count: data.length });
    return { data };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TradePair');
  }
}

/**
 * Belirli bir item için mevcut trade pair'leri listeler
 * Base olarak seçilen item'ın hangi quote'larla eşleştiğini döner
 */
export async function listPairsForItem(baseItemId: string): Promise<{ data: TradePairView[] }> {
  try {
    logger.debug('tradePair.listForItem.start', { baseItemId });

    const pairs = await prisma.tradePair.findMany({
      where: {
        baseItemId,
        status: TradePairStatus.ACTIVE,
      },
      include: {
        baseItem: { select: { id: true, name: true, imageUrl: true } },
        quoteItem: { select: { id: true, name: true, imageUrl: true } },
      },
      orderBy: { volume24h: 'desc' },
    });

    const data: TradePairView[] = pairs.map(pair => ({
      id: pair.id,
      baseItemId: pair.baseItemId,
      baseItemName: pair.baseItem.name,
      baseItemImageUrl: pair.baseItem.imageUrl,
      quoteAsset: pair.quoteAsset,
      quoteItemId: pair.quoteItemId,
      quoteItemName: pair.quoteItem?.name ?? null,
      quoteItemImageUrl: pair.quoteItem?.imageUrl ?? null,
      status: pair.status,
      minQuantity: pair.minQuantity,
      lastPrice: pair.lastPrice?.toString() ?? null,
      volume24h: pair.volume24h.toString(),
      priceChange24h: pair.priceChange24h.toString(),
    }));

    logger.info('tradePair.listForItem.success', { baseItemId, count: data.length });
    return { data };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TradePair');
  }
}

/**
 * Trade edilebilir benzersiz item'ları listeler
 * Aktif pair'i olan tüm unique base item'ları döner
 */
export async function listTradeableItems(): Promise<{
  data: Array<{ id: string; name: string; imageUrl: string | null }>;
}> {
  try {
    logger.debug('tradePair.listTradeableItems.start');

    const pairs = await prisma.tradePair.findMany({
      where: { status: TradePairStatus.ACTIVE },
      select: {
        baseItem: { select: { id: true, name: true, imageUrl: true } },
      },
      distinct: ['baseItemId'],
    });

    const data = pairs.map(p => p.baseItem);

    logger.info('tradePair.listTradeableItems.success', { count: data.length });
    return { data };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TradePair');
  }
}

/**
 * Tek bir trade pair getirir
 */
export async function getTradePair(id: string): Promise<TradePairView> {
  try {
    logger.debug('tradePair.get.start', { id });

    const pair = await prisma.tradePair.findUnique({
      where: { id },
      include: {
        baseItem: { select: { id: true, name: true, imageUrl: true } },
        quoteItem: { select: { id: true, name: true, imageUrl: true } },
      },
    });

    if (!pair) {
      throw new HttpError(404, 'Trade pair not found');
    }

    return {
      id: pair.id,
      baseItemId: pair.baseItemId,
      baseItemName: pair.baseItem.name,
      baseItemImageUrl: pair.baseItem.imageUrl,
      quoteAsset: pair.quoteAsset,
      quoteItemId: pair.quoteItemId,
      quoteItemName: pair.quoteItem?.name ?? null,
      quoteItemImageUrl: pair.quoteItem?.imageUrl ?? null,
      status: pair.status,
      minQuantity: pair.minQuantity,
      lastPrice: pair.lastPrice?.toString() ?? null,
      volume24h: pair.volume24h.toString(),
      priceChange24h: pair.priceChange24h.toString(),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TradePair');
  }
}

/**
 * Trade pair oluşturur (Admin only)
 */
export async function createTradePair(cmd: {
  baseItemId: string;
  quoteAsset: 'USD' | 'ITEM';
  quoteItemId?: string;
  minQuantity?: number;
  pricePrecision?: number;
}): Promise<TradePairView> {
  try {
    logger.debug('tradePair.create.start', cmd);

    ensurePermission('marketplace/CREATE_PAIR', { allowRoles: ['ADMIN', 'SUPER_ADMIN'] });

    // Validate base item exists
    const baseItem = await prisma.item.findUnique({
      where: { id: cmd.baseItemId },
      select: { id: true, name: true, imageUrl: true },
    });

    if (!baseItem) {
      throw new HttpError(404, 'Base item not found');
    }

    // If ITEM quote, validate quote item
    let quoteItem = null;
    if (cmd.quoteAsset === 'ITEM') {
      if (!cmd.quoteItemId) {
        throw new HttpError(400, 'quoteItemId is required when quoteAsset is ITEM');
      }
      quoteItem = await prisma.item.findUnique({
        where: { id: cmd.quoteItemId },
        select: { id: true, name: true, imageUrl: true },
      });
      if (!quoteItem) {
        throw new HttpError(404, 'Quote item not found');
      }
    }

    const pair = await prisma.tradePair.create({
      data: {
        baseItemId: cmd.baseItemId,
        quoteAsset: cmd.quoteAsset,
        quoteItemId: cmd.quoteItemId ?? null,
        minQuantity: cmd.minQuantity ?? 1,
        pricePrecision: cmd.pricePrecision ?? 2,
        status: TradePairStatus.ACTIVE,
      },
    });

    logger.info('tradePair.create.success', { id: pair.id });

    return {
      id: pair.id,
      baseItemId: pair.baseItemId,
      baseItemName: baseItem.name,
      baseItemImageUrl: baseItem.imageUrl,
      quoteAsset: pair.quoteAsset,
      quoteItemId: pair.quoteItemId,
      quoteItemName: quoteItem?.name ?? null,
      quoteItemImageUrl: quoteItem?.imageUrl ?? null,
      status: pair.status,
      minQuantity: pair.minQuantity,
      lastPrice: null,
      volume24h: '0',
      priceChange24h: '0',
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TradePair');
  }
}

/**
 * 24 saat hacim ve fiyat değişimini günceller (Cron job ile çağrılır)
 */
export async function update24hStats(): Promise<void> {
  try {
    logger.debug('tradePair.update24hStats.start');

    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const pairs = await prisma.tradePair.findMany({
      where: { status: TradePairStatus.ACTIVE },
      select: { id: true, lastPrice: true },
    });

    for (const pair of pairs) {
      // Get trades in last 24h
      const trades = await prisma.marketTrade.findMany({
        where: {
          tradePairId: pair.id,
          executedAt: { gte: yesterday },
        },
        orderBy: { executedAt: 'asc' },
        select: {
          price: true,
          totalAmount: true,
        },
      });

      if (trades.length === 0) continue;

      // Calculate volume
      const volume24h = trades.reduce((sum, t) => sum.add(t.totalAmount), new Prisma.Decimal(0));

      // Calculate price change
      const firstPrice = trades[0].price;
      const lastPrice = trades[trades.length - 1].price;
      const priceChange = firstPrice.isZero()
        ? new Prisma.Decimal(0)
        : lastPrice.minus(firstPrice).div(firstPrice).mul(100);

      await prisma.tradePair.update({
        where: { id: pair.id },
        data: {
          volume24h,
          priceChange24h: priceChange,
          lastPrice: lastPrice,
        },
      });
    }

    logger.info('tradePair.update24hStats.success', { pairCount: pairs.length });
  } catch (error) {
    logger.error('tradePair.update24hStats.error', { error });
    throw prismaProblems(error, 'TradePair');
  }
}
