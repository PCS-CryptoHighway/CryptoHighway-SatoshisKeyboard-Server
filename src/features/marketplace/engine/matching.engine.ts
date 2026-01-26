import { MarketOrder, MarketOrderSide, MarketOrderStatus, Prisma, TradePair } from '@prisma/client';
import logger from '../../../core/config/logger';
import { TxOnly } from '../../../core/config/db';

type MatchResult = {
  matchedOrders: Array<{
    oppositeOrderId: string;
    matchedQuantity: number;
    price: Prisma.Decimal;
  }>;
  totalFilledQuantity: number;
};

/**
 * Order Book'tan karşı emirleri bulur ve eşleştirir.
 * Optimistic Concurrency Control ile çakışma önlenir.
 *
 * @param tx Prisma transaction
 * @param order Yeni oluşturulan emir
 * @param tradePair İşlem çifti
 */
export async function matchOrder(
  tx: TxOnly,
  order: MarketOrder,
  tradePair: TradePair,
): Promise<MatchResult> {
  const oppositeSide: MarketOrderSide = order.side === 'BUY' ? 'SELL' : 'BUY';

  logger.debug('matching.engine.start', {
    orderId: order.id,
    side: order.side,
    type: order.type,
    price: order.price?.toString(),
    quantity: order.quantity,
  });

  // Price filter: BUY için ucuz olanları al, SELL için pahalı olanları sat
  const priceFilter: Prisma.MarketOrderWhereInput =
    order.type === 'LIMIT' && order.price
      ? order.side === 'BUY'
        ? { price: { lte: order.price } } // Alıcı: Emir fiyatından düşük veya eşit
        : { price: { gte: order.price } } // Satıcı: Emir fiyatından yüksek veya eşit
      : {}; // MARKET order için tüm fiyatlar

  // Karşı emirleri bul (en iyi fiyattan başlayarak)
  // ⚠️ Self-trade engellemesi: Kendi emirlerini hariç tut
  const oppositeOrders = await tx.marketOrder.findMany({
    where: {
      tradePairId: order.tradePairId,
      side: oppositeSide,
      status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
      remainingQty: { gt: 0 },
      userId: { not: order.userId }, // 🛡️ Self-trade prevention
      ...priceFilter,
    },
    orderBy: [
      // BUY için: En düşük fiyattan başla (best ask)
      // SELL için: En yüksek fiyattan başla (best bid)
      { price: order.side === 'BUY' ? 'asc' : 'desc' },
      { createdAt: 'asc' }, // Aynı fiyatta önce gelen önce eşleşir (FIFO)
    ],
  });

  logger.debug('matching.engine.oppositeOrders', {
    orderId: order.id,
    foundCount: oppositeOrders.length,
  });

  const matchedOrders: MatchResult['matchedOrders'] = [];
  let remainingQty = order.remainingQty;

  for (const opposite of oppositeOrders) {
    if (remainingQty <= 0) break;

    const matchQty = Math.min(remainingQty, opposite.remainingQty);
    const tradePrice = opposite.price!; // Maker fiyatı kullanılır

    // ⚠️ KRİTİK: Optimistic Concurrency Control
    // İki kişi aynı anda aynı emri eşleştirmeye çalışabilir.
    // filledQuantity ile versiyon kontrolü yapıyoruz.
    const updated = await tx.marketOrder.updateMany({
      where: {
        id: opposite.id,
        filledQuantity: opposite.filledQuantity, // Versiyon kontrolü
        status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
      },
      data: {
        filledQuantity: opposite.filledQuantity + matchQty,
        remainingQty: opposite.remainingQty - matchQty,
        status:
          opposite.remainingQty - matchQty === 0
            ? MarketOrderStatus.FILLED
            : MarketOrderStatus.PARTIAL,
        filledAt: opposite.remainingQty - matchQty === 0 ? new Date() : undefined,
      },
    });

    // Başka biri önce eşleşti, bu siparişi atla
    if (updated.count === 0) {
      logger.warn('matching.engine.concurrencySkip', {
        oppositeOrderId: opposite.id,
      });
      continue;
    }

    matchedOrders.push({
      oppositeOrderId: opposite.id,
      matchedQuantity: matchQty,
      price: tradePrice,
    });

    remainingQty -= matchQty;

    logger.info('matching.engine.matched', {
      orderId: order.id,
      oppositeOrderId: opposite.id,
      matchedQuantity: matchQty,
      price: tradePrice.toString(),
    });
  }

  const totalFilledQuantity = order.quantity - remainingQty;

  // Kendi emrimizi güncelle
  if (totalFilledQuantity > 0) {
    await tx.marketOrder.update({
      where: { id: order.id },
      data: {
        filledQuantity: totalFilledQuantity,
        remainingQty: remainingQty,
        status: remainingQty === 0 ? MarketOrderStatus.FILLED : MarketOrderStatus.PARTIAL,
        filledAt: remainingQty === 0 ? new Date() : undefined,
      },
    });
  }

  logger.info('matching.engine.complete', {
    orderId: order.id,
    matchedCount: matchedOrders.length,
    totalFilledQuantity,
    remainingQty,
  });

  return {
    matchedOrders,
    totalFilledQuantity,
  };
}

/**
 * Quote hesaplar - DB'ye yazmadan maliyet tahmini
 * Order book'u tarar, sanal toplama yapar
 */
export async function calculateQuote(
  tx: TxOnly,
  tradePairId: string,
  side: MarketOrderSide,
  quantity: number,
): Promise<{
  estimatedPrice: Prisma.Decimal;
  estimatedTotal: Prisma.Decimal;
  availableQuantity: number;
  fills: Array<{ price: Prisma.Decimal; quantity: number; total: Prisma.Decimal }>;
}> {
  const oppositeSide: MarketOrderSide = side === 'BUY' ? 'SELL' : 'BUY';

  const oppositeOrders = await tx.marketOrder.findMany({
    where: {
      tradePairId,
      side: oppositeSide,
      status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
      remainingQty: { gt: 0 },
    },
    orderBy: [{ price: side === 'BUY' ? 'asc' : 'desc' }, { createdAt: 'asc' }],
    select: {
      price: true,
      remainingQty: true,
    },
  });

  const fills: Array<{ price: Prisma.Decimal; quantity: number; total: Prisma.Decimal }> = [];
  let remainingQty = quantity;
  let totalAmount = new Prisma.Decimal(0);
  let totalFilledQty = 0;

  for (const order of oppositeOrders) {
    if (remainingQty <= 0) break;
    if (!order.price) continue;

    const fillQty = Math.min(remainingQty, order.remainingQty);
    const fillTotal = order.price.mul(fillQty);

    fills.push({
      price: order.price,
      quantity: fillQty,
      total: fillTotal,
    });

    totalAmount = totalAmount.add(fillTotal);
    totalFilledQty += fillQty;
    remainingQty -= fillQty;
  }

  const estimatedPrice =
    totalFilledQty > 0 ? totalAmount.div(totalFilledQty) : new Prisma.Decimal(0);

  return {
    estimatedPrice,
    estimatedTotal: totalAmount,
    availableQuantity: totalFilledQty,
    fills,
  };
}
