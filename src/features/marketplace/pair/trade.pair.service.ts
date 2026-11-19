import { Prisma, TechNetworkStatus } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { TradePairView } from '../deployment/market.deployment.types';
import { tabandanCoinMetni } from '../coin-emri';
import { paraBirimiMi } from '../../sk-cekirdek/para.rules';

/**
 * E09 — 1.x istemcisine coin ağı gösterilmez: coin ağının adetleri telde METİN,
 * o istemci aynı alanları `Int` çözer (`eski-istemci.ts`). Öbür istemcide süzgeç
 * boş nesnedir: sorgu bayt bayt aynı.
 */
const coinsizAg = (eskiIstemci: boolean): Prisma.TechNetworkWhereInput =>
  eskiIstemci ? { minQuantityE8: null, baseItem: { coinSymbol: null } } : {};

/**
 * Aktif trade pair'leri listeler
 */
export async function listTradePairs(eskiIstemci = false): Promise<{ data: TradePairView[] }> {
  try {
    logger.debug('tradePair.list.start');

    // Note: Auto-seeding is now handled efficiently on-demand in store.item.service.ts 
    // when a user actually lists an item for sale. We no longer auto-seed all items here 
    // to prevent test items and unused items from cluttering the pair list.

    const pairs = await prisma.techNetwork.findMany({
      where: { status: TechNetworkStatus.ACTIVE, ...coinsizAg(eskiIstemci) },
      include: {
        baseItem: { select: { id: true, name: true, imageUrl: true, itemCode: true, coinSymbol: true } },
        quoteItem: { select: { id: true, name: true, imageUrl: true, itemCode: true } },
      },
      orderBy: { volume24h: 'desc' },
    });

    const data: TradePairView[] = pairs.map(mapToTradePairView);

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
export async function listPairsForItem(
  baseItemId: string,
  eskiIstemci = false,
): Promise<{ data: TradePairView[] }> {
  try {
    logger.debug('tradePair.listForItem.start', { baseItemId });

    const pairs = await prisma.techNetwork.findMany({
      where: {
        baseItemId,
        status: TechNetworkStatus.ACTIVE,
        ...coinsizAg(eskiIstemci),
      },
      include: {
        baseItem: { select: { id: true, name: true, imageUrl: true, itemCode: true, coinSymbol: true } },
        quoteItem: { select: { id: true, name: true, imageUrl: true, itemCode: true } },
      },
      orderBy: { volume24h: 'desc' },
    });

    const data: TradePairView[] = pairs.map(mapToTradePairView);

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
export async function listTradeableItems(eskiIstemci = false): Promise<{
  data: Array<{ id: string; name: string; imageUrl: string | null }>;
}> {
  try {
    logger.debug('tradePair.listTradeableItems.start');

    const pairs = await prisma.techNetwork.findMany({
      where: { status: TechNetworkStatus.ACTIVE, ...coinsizAg(eskiIstemci) },
      select: {
        baseItem: { select: { id: true, name: true, imageUrl: true, itemCode: true, coinSymbol: true } },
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

    const pair = await prisma.techNetwork.findUnique({
      where: { id },
      include: {
        baseItem: { select: { id: true, name: true, imageUrl: true, itemCode: true, coinSymbol: true } },
        quoteItem: { select: { id: true, name: true, imageUrl: true, itemCode: true } },
      },
    });

    if (!pair) {
      throw new HttpError(404, 'Trade pair not found');
    }

    return mapToTradePairView(pair);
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
  quoteAsset: 'P1X' | 'ITEM';
  quoteItemId?: string;
  minQuantity?: number;
  pricePrecision?: number;
}): Promise<TradePairView> {
  try {
    logger.debug('tradePair.create.start', cmd);

    // Validate base item exists
    const baseItem = await prisma.item.findUnique({
      where: { id: cmd.baseItemId },
      select: { id: true, name: true, imageUrl: true, itemCode: true },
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
        select: { id: true, name: true, imageUrl: true, itemCode: true },
      });
      if (!quoteItem) {
        throw new HttpError(404, 'Quote item not found');
      }
    }

    const pair = await prisma.techNetwork.create({
      data: {
        baseItemId: cmd.baseItemId,
        quoteAsset: cmd.quoteAsset,
        quoteItemId: cmd.quoteItemId ?? null,
        minQuantity: cmd.minQuantity ?? 1,
        pricePrecision: cmd.pricePrecision ?? 2,
        status: TechNetworkStatus.ACTIVE,
      },
    });

    logger.info('tradePair.create.success', { id: pair.id });

    const isUSD = pair.quoteAsset === 'P1X';
    const usdImageUrl =
      'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/items%2Fdollar.png?alt=media';

    return {
      id: pair.id,
      baseItemId: pair.baseItemId,
      baseItemName: baseItem.name,
      baseItemImageUrl: baseItem.imageUrl,
      // iOS ItemIcon yerel pixel-art eşlemesi için (2026-07-16)
      baseItemCode: baseItem.itemCode,
      quoteAsset: pair.quoteAsset,
      quoteItemId: pair.quoteItemId,
      quoteItemName: isUSD ? 'P1X' : (quoteItem?.name ?? null),
      quoteItemImageUrl: isUSD ? usdImageUrl : (quoteItem?.imageUrl ?? null),
      quoteItemCode: isUSD ? null : (quoteItem?.itemCode ?? null),
      status: pair.status,
      minQuantity: pair.minQuantity,
      // Yönetim ucu yalnız genel ağ açar; coin ağı tohumdan doğar (G3) ve DB
      // trigger'ı `minQuantityE8`siz coin ağını zaten reddeder.
      minQuantityCoin: null,
      coinSymbol: null,
      lastPrice: null,
      volume24h: '0',
      priceChange24h: '0',
      high24h: null,
      low24h: null,
      // Yeni doğan çiftte fiyat YOK — "bayat" değil, "henüz hiç olmadı".
      // Bilinmeyeni kötü habere çevirmek de bir yalandır.
      lastPriceStale: false,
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

    const pairs = await prisma.techNetwork.findMany({
      where: { status: TechNetworkStatus.ACTIVE },
      select: { id: true, lastPrice: true },
    });

    let updatedCount = 0;
    let failedCount = 0;

    // BAŞ-HATTI TIKANMASI KAPATILDI (2026-08-12) — N-26'nın (reconcileEvents)
    // birebir aynı sınıfı: döngünün TAMAMI tek dış `try` içindeydi, yani
    // BOZUK TEK ÇİFT arkasındaki bütün çiftleri bayat 24s istatistikleriyle
    // bırakıyordu (hacim, değişim, high/low ekranda donuyor). Her çift kendi
    // kapsülünde işlenir; hata sayılır ve turun sonunda RAPORLANIR.
    for (const pair of pairs) {
      try {
      // Get trades in last 24h
      const trades = await prisma.marketExchange.findMany({
        where: {
          techNetworkId: pair.id,
          executedAt: { gte: yesterday },
        },
        orderBy: { executedAt: 'asc' },
        select: {
          price: true,
          totalAmount: true,
        },
      });

      // ⚠ YORUM DÜZELTİLDİ (2026-08-21): burada "high/low'u koru" yazıyordu
      // ama kod ikisini de NULL'lıyor — yorum ile kod çelişiyordu. Doğrusu:
      // 24 saatte işlem yoksa hacim/değişim SIFIRLANIR, high/low NULL'lanır
      // (çünkü "son 24 saatin en yükseği" diye bir şey yoktur), `lastPrice`
      // ise KORUNUR — tarihsel bilgi silinmez. Korunan değerin BAYAT olduğu
      // artık DTO'da `lastPriceStale` ile taşınıyor ([54]).
      if (trades.length === 0) {
        await prisma.techNetwork.update({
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

      // Calculate volume (toplam işlem hacmi)
      const volume24h = trades.reduce((sum, t) => sum.add(t.totalAmount), new Prisma.Decimal(0));

      // Calculate price change (ilk ve son fiyat arasındaki % değişim)
      const firstPrice = trades[0].price;
      const lastPrice = trades[trades.length - 1].price;
      const priceChange = firstPrice.isZero()
        ? new Prisma.Decimal(0)
        : lastPrice.minus(firstPrice).div(firstPrice).mul(100);

      // Calculate high and low prices
      let high24h = trades[0].price;
      let low24h = trades[0].price;

      for (const trade of trades) {
        if (trade.price.gt(high24h)) {
          high24h = trade.price;
        }
        if (trade.price.lt(low24h)) {
          low24h = trade.price;
        }
      }

      await prisma.techNetwork.update({
        where: { id: pair.id },
        data: {
          volume24h,
          priceChange24h: priceChange,
          lastPrice: lastPrice,
          high24h,
          low24h,
        },
      });

      updatedCount++;
      } catch (pairError) {
        // Tek çiftin hatası turu düşürmez — sayılır, adıyla loglanır.
        failedCount++;
        logger.error('tradePair.update24hStats.pairFailed', {
          pairId: pair.id,
          error: pairError instanceof Error ? pairError.message : String(pairError),
        });
      }
    }

    // SESSİZ KISMİ TUR YOK: kaç çiftin bayat kaldığı her turda görünür.
    logger.info('tradePair.update24hStats.success', {
      pairCount: pairs.length,
      updatedCount,
      failedCount,
    });
  } catch (error) {
    logger.error('tradePair.update24hStats.error', { error });
    throw prismaProblems(error, 'TradePair');
  }
}

/**
 * One-shot idempotent backfill — for every distinct itemId currently owned
 * by any user, ensure a TradePair against GOLD exists. Closes the gap for
 * pre-existing drops awarded before lfa.drop.ts started auto-creating
 * pairs at award time. Designed to run on every boot: idempotent via the
 * @@unique([baseItemId, quoteAsset, quoteItemId]) constraint, so repeat
 * boots are noop-cheap once the catalog is filled.
 */
export async function backfillTradePairsForOwnedItems(): Promise<void> {
  try {
    const goldItem = await prisma.item.findFirst({ where: { itemCode: 'GOLD' } });
    if (!goldItem) {
      logger.warn('tradePair.backfill.skip — GOLD item missing from DB');
      return;
    }

    const distinctItems = await prisma.userItem.findMany({
      select: {
        itemId: true,
        item: { select: { itemCode: true } },
      },
      distinct: ['itemId'],
    });

    let upsertedCount = 0;
    for (const ui of distinctItems) {
      if (paraBirimiMi(ui.item.itemCode)) continue; // para birimi çift açmaz (GOLD · H2O)

      // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
      await prisma.techNetwork.createMany({
        data: {
          baseItemId: ui.itemId,
          quoteAsset: 'ITEM',
          quoteItemId: goldItem.id,
          status: TechNetworkStatus.ACTIVE,
          minQuantity: 1,
          pricePrecision: 2,
        },
        skipDuplicates: true,
      });
      upsertedCount++;
    }

    logger.info('tradePair.backfill.success', {
      distinctOwnedItems: distinctItems.length,
      upsertedCount,
    });
  } catch (error) {
    logger.error('tradePair.backfill.error', { error });
  }
}

function mapToTradePairView(pair: any): TradePairView {
  const isUSD = pair.quoteAsset === 'P1X';
  const usdImageUrl =
    'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/items%2Fdollar.png?alt=media';

  return {
    id: pair.id,
    baseItemId: pair.baseItemId,
    baseItemName: pair.baseItem.name,
    baseItemImageUrl: pair.baseItem.imageUrl,
    // iOS ItemIcon yerel pixel-art eşlemesi için (2026-07-16)
    baseItemCode: pair.baseItem.itemCode,
    quoteAsset: pair.quoteAsset,
    quoteItemId: pair.quoteItemId,
    quoteItemName: isUSD ? 'P1X' : (pair.quoteItem?.name ?? null),
    quoteItemImageUrl: isUSD ? usdImageUrl : (pair.quoteItem?.imageUrl ?? null),
    quoteItemCode: isUSD ? null : (pair.quoteItem?.itemCode ?? null),
    status: pair.status,
    minQuantity: pair.minQuantity,
    // KARAR 25 — coin ağında asgari emir E8 (metin); sembol coin kimliği.
    minQuantityCoin: pair.minQuantityE8 != null ? tabandanCoinMetni(pair.minQuantityE8) : null,
    coinSymbol: pair.baseItem?.coinSymbol ?? null,
    lastPrice: pair.lastPrice?.toString() ?? null,
    volume24h: pair.volume24h.toString(),
    priceChange24h: pair.priceChange24h.toString(),
    high24h: pair.high24h?.toString() ?? null,
    low24h: pair.low24h?.toString() ?? null,
    // [54] — `high24h == null` = "son 24 saatte hiç işlem yok". O durumda
    // `lastPrice` KORUNUYOR ama artık "son fiyat" değil, ESKİ bir fiyattır.
    // Prod'da 26 çift bunu 38-626 saatlik yaşlarla taşıyordu ve hiçbir
    // yüzey söylemiyordu.
    lastPriceStale: pair.lastPrice != null && pair.high24h == null,
  };
}
