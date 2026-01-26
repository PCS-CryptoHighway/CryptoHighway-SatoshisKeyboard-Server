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
      high24h: pair.high24h?.toString() ?? null,
      low24h: pair.low24h?.toString() ?? null,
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
      high24h: pair.high24h?.toString() ?? null,
      low24h: pair.low24h?.toString() ?? null,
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
      high24h: pair.high24h?.toString() ?? null,
      low24h: pair.low24h?.toString() ?? null,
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
      high24h: null,
      low24h: null,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TradePair');
  }
}

/**
 * 24 saat hacim ve fiyat değişimini günceller (Cron job ile çağrılır)
 * 
 * Hesaplama yöntemi: Rolling 24h (son 24 saat)
 * - volume24h: Son 24 saatteki toplam işlem hacmi
 * - priceChange24h: Son 24 saatteki ilk ve son işlem fiyatı arasındaki % değişim
 * - high24h: Son 24 saatteki en yüksek fiyat
 * - low24h: Son 24 saatteki en düşük fiyat
 * - lastPrice: En son gerçekleşen işlemin fiyatı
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

    let updatedCount = 0;

    for (const pair of pairs) {
      // 1) Aggregate ile high, low, volume hesapla (DB seviyesinde - hızlı!)
      const aggregateResult = await prisma.marketTrade.aggregate({
        where: {
          tradePairId: pair.id,
          executedAt: { gte: yesterday },
        },
        _max: { price: true },
        _min: { price: true },
        _sum: { totalAmount: true },
        _count: { id: true },
      });

      // Trade yoksa sıfırla
      if (aggregateResult._count.id === 0) {
        await prisma.tradePair.update({
          where: { id: pair.id },
          data: {
            volume24h: new Prisma.Decimal(0),
            priceChange24h: new Prisma.Decimal(0),
            high24h: null,
            low24h: null,
          },
        });
        continue;
      }

      // 2) İlk ve son trade'i al (priceChange hesabı için)
      const [firstTrade, lastTrade] = await Promise.all([
        prisma.marketTrade.findFirst({
          where: { tradePairId: pair.id, executedAt: { gte: yesterday } },
          orderBy: { executedAt: 'asc' },
          select: { price: true },
        }),
        prisma.marketTrade.findFirst({
          where: { tradePairId: pair.id, executedAt: { gte: yesterday } },
          orderBy: { executedAt: 'desc' },
          select: { price: true },
        }),
      ]);

      // Değerleri al
      const high24h = aggregateResult._max.price;
      const low24h = aggregateResult._min.price;
      const volume24h = aggregateResult._sum.totalAmount ?? new Prisma.Decimal(0);

      // Price change hesapla
      const firstPrice = firstTrade?.price ?? new Prisma.Decimal(0);
      const lastPrice = lastTrade?.price ?? new Prisma.Decimal(0);
      const priceChange = firstPrice.isZero()
        ? new Prisma.Decimal(0)
        : lastPrice.minus(firstPrice).div(firstPrice).mul(100);

      await prisma.tradePair.update({
        where: { id: pair.id },
        data: {
          volume24h,
          priceChange24h: priceChange,
          lastPrice: lastPrice.isZero() ? pair.lastPrice : lastPrice,
          high24h,
          low24h,
        },
      });

      updatedCount++;
    }

    logger.info('tradePair.update24hStats.success', { 
      pairCount: pairs.length, 
      updatedCount 
    });
  } catch (error) {
    logger.error('tradePair.update24hStats.error', { error });
    throw prismaProblems(error, 'TradePair');
  }
}
