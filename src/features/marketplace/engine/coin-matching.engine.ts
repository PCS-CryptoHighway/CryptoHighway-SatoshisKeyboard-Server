/**
 * COİN AĞI EŞLEŞME MOTORU (M1-E D6 · KARAR 25 · G4)
 *
 * `matchOrder`ın coin dalı: adet `…E8` sütunlarında (bigint, 1 coin = 10⁸),
 * int4 üçlüsü 0'a kilitli (DB CHECK). Ayrı dosya, ayrı fonksiyon — genel
 * yol (`matching.engine.ts`) BAYT BAYT aynı kalır (T7); coin yolu yalnız
 * sanal $ (P1X) bilir: coin ağı ITEM quote alamaz (DB trigger), bu yüzden
 * `Math.ceil(totalDetails.toNumber())` yoluna coin hiç girmez.
 *
 * Kurallar (genel motorla aynı, birim farklı):
 *   · fiyat = MAKER fiyatı (P1X/coin, ≤ 6 ondalık); dolum tutarı tamsayı P1X,
 *     YUKARI (KARAR 25(d)): alıcı değerin altında ödemez, satıcı aynısını
 *     alır, toplam sıfır (T4). Yuvarlama ALICI EMRİ DÜZEYİNDE BİRİKİMLİDİR:
 *     ödenen_i = ceil(Σ_{j≤i} değer_j) − Σ_{j<i} ödenen_j. Dolum başına ayrı
 *     ceil ÖLÇÜLDÜ ve reddedildi: 0,2+0,2+0,2 SOL @ 11963 → 3 × 2393 = 7179 >
 *     rezerv ceil(7177,8) = 7178; üçüncü dolum rezervi aşar, işlem düşer, emir
 *     asılı kalır. Birikimli toplam daima ceil(Σ değer) ≤ ceil(limit × adet) =
 *     rezerv; tek dolumda vektörle birebir (0,5 SOL → 5.982 P1X = $59,82).
 *     Bedel: çok parçalı dolumda tek bir satıcı kendi parçasının değerinin
 *     en çok 1 P1X (1 kuruş) altını alabilir — kuruş bölünemez, o kuruş
 *     önceki dolumda ödendi; sistemde para ne basılır ne yanar.
 *   · kendi emrinle eşleşme yok; bot-bot eşleşmesi yok; aynı fiyatta insan önce.
 *   · iyimser sürüm denetimi `filledQuantityE8` üzerinden.
 *   · satıcı stoğu koşullu düşer (`quantityE8 >= matchE8`), alıcı satırı
 *     `quantity: 0` ile doğar (coin satırında int4 = 0; DB kilidi).
 *   · rezervasyon: `consumedQuantityE8` artar; iptal/artık iade genel motorla
 *     aynı (P1X hard-lock → `releaseFunds`).
 */
import {
  MarketDeployment,
  MarketDeploymentSide,
  MarketDeploymentStatus,
  Prisma,
  TechNetwork,
  MemoryCoreTransactionType,
} from '@prisma/client';
import logger from '../../../core/config/logger';
import { TxOnly } from '../../../core/config/db';
import { withDrawFunds, depositFunds, releaseFunds } from '../../memoryCore/memoryCore.service';
import { getBotUserIds, isBotUser } from '../../bots/bot.identity';
import { coinTutariP1x } from '../coin-emri';
import { tabanUsdDegeri } from '../../market/coin-birimi';

/** Alıcı emrinin bugüne dek dolan KESİN değeri (P1X, yuvarlamasız) ve ödediği tamsayı P1X — kendi dolum satırlarından. */
async function alicininBirikimi(tx: TxOnly, buyOrderId: string): Promise<{ deger: Prisma.Decimal; odenen: Prisma.Decimal }> {
  const [r] = await tx.$queryRaw<Array<{ deger: string; odenen: string }>>`
    SELECT (COALESCE(SUM(price * "quantityE8"), 0) / 100000000)::text AS deger,
           COALESCE(SUM("totalAmount"), 0)::text AS odenen
      FROM "MarketExchange" WHERE "buyOrderId" = ${buyOrderId}`;
  return { deger: new Prisma.Decimal(r?.deger ?? 0), odenen: new Prisma.Decimal(r?.odenen ?? 0) };
}

/** Bu dolumun tutarı (tamsayı P1X): birikimli değerin tavanı − önceden ödenen. */
function birikimliTutar(b: { deger: Prisma.Decimal; odenen: Prisma.Decimal }, degerI: Prisma.Decimal): Prisma.Decimal {
  return b.deger.add(degerI).toDecimalPlaces(0, Prisma.Decimal.ROUND_UP).minus(b.odenen);
}

export type CoinMatchResult = {
  matchedOrders: Array<{ oppositeOrderId: string; matchedQuantityE8: bigint; price: Prisma.Decimal }>;
  totalFilledQuantityE8: bigint;
  filledOrderIds: string[];
  hasMore: boolean;
};

const e8 = (v: bigint | null, alan: string, emirId: string): bigint => {
  // Coin emrinde E8 üçlüsü DB kilidiyle DOLUDUR; null görmek şema/kilit ihlalidir — sessiz 0 yok.
  if (v === null) throw new Error(`COIN_ORDER_E8_MISSING ${alan} order=${emirId}`);
  return v;
};

/** Rezerve coin stoğunun koşullu düşümü — genel motorun `dusRezerveStok`unun E8 ikizi. */
async function dusRezerveCoinStok(tx: TxOnly, userItemId: string, miktarE8: bigint, baglam: Record<string, unknown>) {
  const sonuc = await tx.userItem.updateMany({
    where: { id: userItemId, quantityE8: { gte: miktarE8 } },
    data: { quantityE8: { decrement: miktarE8 } },
  });
  if (sonuc.count === 0) {
    logger.error('marketplace.coin.fill.stock_invariant_violated', { userItemId, miktarE8: miktarE8.toString(), ...baglam });
    throw new Error(`STOCK_INVARIANT_VIOLATED userItem=${userItemId} needE8=${miktarE8}`);
  }
}

export async function matchCoinOrder(
  tx: TxOnly,
  order: MarketDeployment,
  tradePair: TechNetwork,
  limit: number = 50,
): Promise<CoinMatchResult> {
  if (tradePair.quoteAsset !== 'P1X') {
    // DB trigger zaten reddeder; burada da sessiz geçiş yok.
    throw new Error(`COIN_RAIL_NOT_OPEN pair=${tradePair.id} quote=${tradePair.quoteAsset}`);
  }
  const oppositeSide: MarketDeploymentSide = order.side === 'BUY' ? 'SELL' : 'BUY';
  const orderRemainingE8 = e8(order.remainingQtyE8, 'remainingQtyE8', order.id);
  const orderQuantityE8 = e8(order.quantityE8, 'quantityE8', order.id);

  logger.debug('matching.coin.start', { orderId: order.id, side: order.side, remainingQtyE8: orderRemainingE8.toString() });

  let priceFilter: Prisma.MarketDeploymentWhereInput = {};
  if (order.type === 'LIMIT' && order.price) {
    priceFilter = order.side === 'BUY' ? { price: { lte: order.price } } : { price: { gte: order.price } };
  } else if (order.type === 'MARKET') {
    if (order.side === 'BUY' && order.maxPrice) priceFilter = { price: { lte: order.maxPrice } };
    else if (order.side === 'SELL' && order.minPrice) priceFilter = { price: { gte: order.minPrice } };
  }
  const now = new Date();

  const initiatorIsBot = await isBotUser(order.userId);
  const botIds = await getBotUserIds();
  const excludedUserIds = new Set<string>([order.userId]);
  if (initiatorIsBot && botIds) for (const id of botIds) excludedUserIds.add(id);

  const oppositeOrders = await tx.marketDeployment.findMany({
    where: {
      techNetworkId: order.techNetworkId,
      side: oppositeSide,
      status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
      remainingQtyE8: { gt: 0n },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      userId: { notIn: Array.from(excludedUserIds) },
      ...priceFilter,
    },
    orderBy: [{ price: order.side === 'BUY' ? 'asc' : 'desc' }, { user: { isBot: 'asc' } }, { createdAt: 'asc' }],
    take: limit,
  });

  const matchedOrders: CoinMatchResult['matchedOrders'] = [];
  const filledOrderIds: string[] = [];
  let remainingE8 = orderRemainingE8;
  let spentForOrder = new Prisma.Decimal(0);
  // Taker alıcıysa birikim bir kez okunur, döngüde yerel güncellenir.
  const takerBirikim = order.side === 'BUY' ? await alicininBirikimi(tx, order.id) : null;

  for (const opposite of oppositeOrders) {
    if (remainingE8 <= 0n) break;
    const oppRemainingE8 = e8(opposite.remainingQtyE8, 'remainingQtyE8', opposite.id);
    const oppFilledE8 = e8(opposite.filledQuantityE8, 'filledQuantityE8', opposite.id);

    const matchE8 = remainingE8 < oppRemainingE8 ? remainingE8 : oppRemainingE8;
    const tradePrice = opposite.price!; // maker fiyatı
    const degerI = tabanUsdDegeri(matchE8, tradePrice); // kesin değer (P1X, yuvarlamasız)
    // Alıcı emri düzeyinde birikimli yuvarlama (başlık): taker alıcıysa yerel
    // birikim, maker alıcıysa onun kendi dolum satırlarından okunur.
    const birikim = order.side === 'BUY' ? takerBirikim! : await alicininBirikimi(tx, opposite.id);
    const totalDetails = birikimliTutar(birikim, degerI); // tamsayı P1X
    birikim.deger = birikim.deger.add(degerI);
    birikim.odenen = birikim.odenen.add(totalDetails);

    if (order.side === 'BUY') spentForOrder = spentForOrder.add(totalDetails);

    const oppositeIsFilled = oppRemainingE8 - matchE8 === 0n;
    const oppositeUpdateData: Prisma.MarketDeploymentUpdateManyMutationInput = {
      filledQuantityE8: oppFilledE8 + matchE8,
      remainingQtyE8: oppRemainingE8 - matchE8,
      status: oppositeIsFilled ? MarketDeploymentStatus.FILLED : MarketDeploymentStatus.PARTIAL,
      filledAt: oppositeIsFilled ? new Date() : undefined,
    };
    if (order.side === 'SELL' && opposite.reservedAmount && opposite.reservedAmount.gt(0) && totalDetails.gt(0)) {
      // Maker alıcı: rezervi dolum tutarı kadar düşer (birikimli ⇒ rezervi aşamaz).
      oppositeUpdateData.reservedAmount = { decrement: totalDetails };
    }

    const updated = await tx.marketDeployment.updateMany({
      where: {
        id: opposite.id,
        filledQuantityE8: oppFilledE8, // sürüm denetimi (E8)
        status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
      },
      data: oppositeUpdateData,
    });
    if (updated.count === 0) continue;
    if (oppositeIsFilled) filledOrderIds.push(opposite.id);

    const trade = await tx.marketExchange.create({
      data: {
        techNetworkId: tradePair.id,
        buyerId: order.side === 'BUY' ? order.userId : opposite.userId,
        sellerId: order.side === 'SELL' ? order.userId : opposite.userId,
        buyOrderId: order.side === 'BUY' ? order.id : opposite.id,
        sellOrderId: order.side === 'SELL' ? order.id : opposite.id,
        price: tradePrice,
        quantity: 0, // coin dolumunda int4 = 0 (DB CHECK); adet quantityE8'de
        quantityE8: matchE8,
        totalAmount: totalDetails,
      },
    });
    const buyerId = trade.buyerId;
    const sellerId = trade.sellerId;

    // 2.1 sanal $: alıcının rezervinden düş, satıcıya yatır (aynı tutar → toplam 0).
    //     Tutar 0 olabilir (toz dolum: kuruş önceki dolumda ödendi) — 0'lık defter satırı yazılmaz.
    if (totalDetails.gt(0)) {
      await withDrawFunds(
        tx,
        { userId: buyerId, amount: totalDetails, source: 'RESERVED', pool: 'TERMINAL' },
        { type: MemoryCoreTransactionType.TRADE_BUY, referenceId: trade.id, referenceType: 'MARKET_TRADE', description: `Coin Buy Pair:${tradePair.id}` },
      );
      await depositFunds(
        tx,
        { userId: sellerId, amount: totalDetails, pool: 'TERMINAL' },
        { type: MemoryCoreTransactionType.TRADE_SELL, referenceId: trade.id, referenceType: 'MARKET_TRADE', description: `Coin Sell Pair:${tradePair.id}` },
      );
    }

    // 2.2 coin: satıcı rezervasyonu tüketilir, stok düşer, alıcıya yazılır
    const sellOrder = order.side === 'SELL' ? order : opposite;
    if (sellOrder.reservedItemId) {
      await tx.marketItemReservation.updateMany({
        where: { marketOrderId: sellOrder.id },
        data: { consumedQuantityE8: { increment: matchE8 } },
      });
      await dusRezerveCoinStok(tx, sellOrder.reservedItemId, matchE8, { orderId: sellOrder.id, rol: 'SELL_base' });
    }
    await tx.userItem.upsert({
      where: { user_item_unique_user_item: { userId: buyerId, itemId: tradePair.baseItemId, level: 0 } },
      update: { quantityE8: { increment: matchE8 } },
      create: {
        userId: buyerId,
        itemId: tradePair.baseItemId,
        level: 0,
        quantity: 0, // coin satırında int4 kilitli (varsayılan 1 DEĞİL)
        quantityE8: matchE8,
        origin: 'EARNED',
        acquisition: 'PURCHASED_GOLD',
      },
    });

    await tx.techNetwork.update({ where: { id: tradePair.id }, data: { lastPrice: tradePrice } });

    matchedOrders.push({ oppositeOrderId: opposite.id, matchedQuantityE8: matchE8, price: tradePrice });
    remainingE8 -= matchE8;
  }

  const totalFilledE8 = orderQuantityE8 - remainingE8;
  if (totalFilledE8 > 0n) {
    const isFilled = remainingE8 === 0n;
    const updateData: Prisma.MarketDeploymentUpdateInput = {
      filledQuantityE8: totalFilledE8,
      remainingQtyE8: remainingE8,
      status: isFilled ? MarketDeploymentStatus.FILLED : MarketDeploymentStatus.PARTIAL,
      filledAt: isFilled ? new Date() : undefined,
    };
    if (order.reservedAmount && order.reservedAmount.gt(0)) {
      if (spentForOrder.gt(0)) updateData.reservedAmount = { decrement: spentForOrder };
      if (isFilled && order.side === 'BUY') {
        const leftover = order.reservedAmount.minus(spentForOrder);
        if (leftover.gt(0)) {
          await releaseFunds(
            tx,
            { userId: order.userId, amount: leftover, pool: 'TERMINAL' },
            { type: MemoryCoreTransactionType.RELEASE, referenceId: order.id, referenceType: 'MARKET_ORDER', description: 'Unused reservation return' },
          );
          updateData.reservedAmount = new Prisma.Decimal(0);
        }
      }
    }
    await tx.marketDeployment.update({ where: { id: order.id }, data: updateData });
    if (isFilled) filledOrderIds.push(order.id);
  }

  return {
    matchedOrders,
    totalFilledQuantityE8: totalFilledE8,
    filledOrderIds,
    hasMore: oppositeOrders.length === limit && remainingE8 > 0n,
  };
}

/** Coin ağında tahmin — defteri tarar, E8 toplar; tutarlar tamsayı P1X (yukarı). */
export async function calculateCoinQuote(
  tx: TxOnly,
  techNetworkId: string,
  side: MarketDeploymentSide,
  quantityE8: bigint,
  priceCap?: Prisma.Decimal | null,
): Promise<{
  estimatedPrice: Prisma.Decimal;
  estimatedTotal: Prisma.Decimal;
  availableQuantityE8: bigint;
  fills: Array<{ price: Prisma.Decimal; quantityE8: bigint; total: Prisma.Decimal }>;
}> {
  const oppositeSide: MarketDeploymentSide = side === 'BUY' ? 'SELL' : 'BUY';
  const now = new Date();
  const priceFilter: Prisma.MarketDeploymentWhereInput = priceCap
    ? { price: side === 'BUY' ? { lte: priceCap } : { gte: priceCap } }
    : {};

  const oppositeOrders = await tx.marketDeployment.findMany({
    where: {
      techNetworkId,
      side: oppositeSide,
      status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
      remainingQtyE8: { gt: 0n },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      ...priceFilter,
    },
    orderBy: [{ price: side === 'BUY' ? 'asc' : 'desc' }, { createdAt: 'asc' }],
    select: { price: true, remainingQtyE8: true },
  });

  const fills: Array<{ price: Prisma.Decimal; quantityE8: bigint; total: Prisma.Decimal }> = [];
  let remainingE8 = quantityE8;
  let totalAmount = new Prisma.Decimal(0);
  let totalFilledE8 = 0n;

  for (const o of oppositeOrders) {
    if (remainingE8 <= 0n) break;
    if (!o.price || o.remainingQtyE8 === null) continue;
    const fillE8 = remainingE8 < o.remainingQtyE8 ? remainingE8 : o.remainingQtyE8;
    const fillTotal = coinTutariP1x(fillE8, o.price);
    fills.push({ price: o.price, quantityE8: fillE8, total: fillTotal });
    totalAmount = totalAmount.add(fillTotal);
    totalFilledE8 += fillE8;
    remainingE8 -= fillE8;
  }

  // ortalama fiyat: P1X / coin (coin = E8 / 1e8)
  const estimatedPrice =
    totalFilledE8 > 0n
      ? totalAmount.mul(100_000_000).div(new Prisma.Decimal(totalFilledE8.toString()))
      : new Prisma.Decimal(0);

  return { estimatedPrice, estimatedTotal: totalAmount, availableQuantityE8: totalFilledE8, fills };
}
