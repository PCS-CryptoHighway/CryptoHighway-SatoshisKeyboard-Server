import { Prisma } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { MARKET_TRADE_CURSOR_DEFAULTS, MARKET_TRADE_SORT_CFG } from './market.trade.config';
import { dolumAdedi, tabandanCoinMetni } from '../coin-emri';

export type MarketTradeView = {
  id: string;
  techNetworkId: string;
  // FIX (audit): buyerId/sellerId public trade-tape'ten kaldırıldı (PII — herkese karşı-taraf
  // kimliği ifşası). Kullanıcının KENDİ trade'leri ayrı endpoint'te 'role' ile döner.
  price: string;
  /** KARAR 25 — coin dolumunda METİN ("0.5"); genel dolumda sayı. */
  quantity: number | string;
  totalAmount: string;
  executedAt: Date;
  baseItemName: string;
  baseItemImageUrl: string;
};

export type UserTradeView = {
  id: string;
  role: 'seller' | 'buyer';
  price: string;
  quantity: number | string;
  totalAmount: string;
  baseItemName: string;
  baseItemImageUrl: string;
  quoteItemName: string;
  quoteItemImageUrl: string;
  executedAt: Date;
};

/**
 * Trade history listeler (chart data için)
 */
export async function listMarketTrades(req: ListItemRequest, techNetworkId?: string) {
  const { sort, cursor, limit } = req.query;

  try {
    logger.debug('marketTrade.list.start', { techNetworkId, cursor, limit, sort });

    const where: Prisma.MarketExchangeWhereInput = techNetworkId ? { techNetworkId } : {};

    const orderByRaw = buildOrderBy(sort, MARKET_TRADE_SORT_CFG, MARKET_TRADE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 50), 200));

    const result = await listWithCursorKeyset<
      Prisma.MarketExchangeWhereInput,
      Prisma.MarketExchangeGetPayload<{ include: { techNetwork: { include: { baseItem: true } } } }>,
      MarketTradeView
    >({
      prismaFindMany: args =>
        prisma.marketExchange.findMany({
          ...(args as Prisma.MarketExchangeFindManyArgs),
          include: { techNetwork: { include: { baseItem: true } } },
        }),
      sortCfg: MARKET_TRADE_SORT_CFG,
      cursorDefaults: MARKET_TRADE_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: trade => ({
        id: trade.id,
        techNetworkId: trade.techNetworkId,
        price: trade.price.toString(),
        quantity: dolumAdedi(trade),
        totalAmount: trade.totalAmount.toString(),
        executedAt: trade.executedAt,
        baseItemName: trade.techNetwork.baseItem.name,
        baseItemImageUrl: trade.techNetwork.baseItem.imageUrl,
      }),
    });

    logger.info('marketTrade.list.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketTrade');
  }
}

/**
 * Kullanıcının kendi trade geçmişi
 */
export async function listUserTrades(req: ListItemRequest, userId: string) {
  const { sort, cursor, limit } = req.query;

  try {
    logger.debug('marketTrade.listUser.start', { userId, cursor, limit, sort });

    const where: Prisma.MarketExchangeWhereInput = {
      OR: [{ buyerId: userId }, { sellerId: userId }],
    };

    const orderByRaw = buildOrderBy(sort, MARKET_TRADE_SORT_CFG, MARKET_TRADE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 50), 200));

    const result = await listWithCursorKeyset<
      Prisma.MarketExchangeWhereInput,
      Prisma.MarketExchangeGetPayload<{
        include: { techNetwork: { include: { baseItem: true; quoteItem: true } } };
      }>,
      UserTradeView
    >({
      prismaFindMany: args =>
        prisma.marketExchange.findMany({
          ...(args as Prisma.MarketExchangeFindManyArgs),
          include: { techNetwork: { include: { baseItem: true, quoteItem: true } } },
        }),
      sortCfg: MARKET_TRADE_SORT_CFG,
      cursorDefaults: MARKET_TRADE_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: trade => ({
        id: trade.id,
        price: trade.price.toString(),
        quantity: dolumAdedi(trade),
        totalAmount: trade.totalAmount.toString(),
        executedAt: trade.executedAt,
        baseItemName: trade.techNetwork.baseItem.name,
        baseItemImageUrl: trade.techNetwork.baseItem.imageUrl,
        quoteItemName: trade.techNetwork.quoteItem?.name ?? 'P1X',
        quoteItemImageUrl:
          trade.techNetwork.quoteItem?.imageUrl ??
          'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/items%2Fdollar.png?alt=media',
        role: trade.buyerId === userId ? 'buyer' : 'seller',
      }),
    });

    logger.info('marketTrade.listUser.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketTrade');
  }
}

/** #177: OHLC penceresi en çok bu kadar aralık (istemci `limit`i). */
export const OHLC_EN_COK_ARALIK = 500;
/** #177: tek OHLC isteğinin belleğe çektiği en çok işlem (en yeniler korunur). */
export const OHLC_EN_COK_ISLEM = 20000;

/**
 * OHLC data for charts (TradingView format)
 */
export async function getOHLCData(
  techNetworkId: string,
  interval: '1m' | '5m' | '15m' | '1h' | '4h' | '1d' = '1h',
  limit: number = 100,
) {
  try {
    logger.debug('marketTrade.ohlc.start', { techNetworkId, interval, limit });

    // Interval to milliseconds
    const intervalMs: Record<string, number> = {
      '1m': 60 * 1000,
      '5m': 5 * 60 * 1000,
      '15m': 15 * 60 * 1000,
      '1h': 60 * 60 * 1000,
      '4h': 4 * 60 * 60 * 1000,
      '1d': 24 * 60 * 60 * 1000,
    };

    const ms = intervalMs[interval] ?? intervalMs['1h'];
    // #177: pencere sınırlı — `limit` 500 aralıkla sıkıştırılır (NaN → 100).
    const aralik = Math.min(Math.max(1, Math.floor(limit) || 100), OHLC_EN_COK_ARALIK);
    const since = new Date(Date.now() - ms * aralik);

    // #177: `take` tavanı. Kesilme EN YENİ işlemleri atmasın diye `desc` + `take`,
    // ardından bellekte `reverse()` → eski artan sırayla gruplanır. Tavanın
    // altında mum çıktısı bayt bayt aynıdır.
    const trades = (
      await prisma.marketExchange.findMany({
        where: {
          techNetworkId,
          executedAt: { gte: since },
        },
        orderBy: { executedAt: 'desc' },
        take: OHLC_EN_COK_ISLEM,
        select: {
          price: true,
          quantity: true,
          quantityE8: true,
          executedAt: true,
        },
      })
    ).reverse();

    // KARAR 25 (G5) — coin ağında mum hacmi E8 ile toplanır (bigint, `number`
    // yok) ve METİN döner; genel ağda sayı, bayt bayt eski. Bir ağın bütün
    // dolumları aynı türdendir (DB kilidi): ilk dolum türü belirler.
    const coin = trades.length > 0 && trades[0].quantityE8 != null;

    // Group trades into candles
    const candles: Map<
      number,
      {
        open: Prisma.Decimal;
        high: Prisma.Decimal;
        low: Prisma.Decimal;
        close: Prisma.Decimal;
        volume: number;
        volumeE8: bigint;
      }
    > = new Map();

    for (const trade of trades) {
      const bucket = Math.floor(trade.executedAt.getTime() / ms) * ms;

      if (!candles.has(bucket)) {
        candles.set(bucket, {
          open: trade.price,
          high: trade.price,
          low: trade.price,
          close: trade.price,
          volume: trade.quantity,
          volumeE8: trade.quantityE8 ?? 0n,
        });
      } else {
        const candle = candles.get(bucket)!;
        if (trade.price.gt(candle.high)) candle.high = trade.price;
        if (trade.price.lt(candle.low)) candle.low = trade.price;
        candle.close = trade.price;
        candle.volume += trade.quantity;
        candle.volumeE8 += trade.quantityE8 ?? 0n;
      }
    }

    const data = Array.from(candles.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([time, candle]) => ({
        time,
        open: candle.open.toString(),
        high: candle.high.toString(),
        low: candle.low.toString(),
        close: candle.close.toString(),
        volume: (coin ? tabandanCoinMetni(candle.volumeE8) : candle.volume) as number | string,
      }));

    logger.info('marketTrade.ohlc.success', { techNetworkId, candleCount: data.length });
    return { data };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketTrade');
  }
}
