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
import { coinAgi } from '../coin-emri';
import { matchCoinOrder } from './coin-matching.engine';
import { cancelMarketDeploymentTx } from '../deployment/market.deployment.iptal';
import { kazanimIziniYukselt } from '../../user/item/kazanim.db';

type MatchResult = {
  matchedOrders: Array<{
    oppositeOrderId: string;
    /** Genel ağda adet (number); coin ağında taban birim E8 (bigint) — KARAR 25. */
    matchedQuantity: number | bigint;
    price: Prisma.Decimal;
  }>;
  totalFilledQuantity: number | bigint;
  filledOrderIds: string[];
};

/**
 * KARAR 130 (c): karşı emrin rezerve satırı bu eşleşmeyi taşıyor mu?
 * SELL → baz eşya adedi; ITEM karşılıklı çiftte BUY → karşı eşya adedi
 * (`dusRezerveStok`un aynı sorusu, fırlatmadan). P1X rezervi bakiyededir,
 * satırla azalmaz → burada sorulmaz.
 */
async function karsiEmirStokTutmuyor(
  tx: TxOnly,
  opposite: MarketDeployment,
  tradePair: TechNetwork,
  matchQty: number,
  tradePrice: Prisma.Decimal,
): Promise<boolean> {
  if (!opposite.reservedItemId) return false;
  let gereken: number;
  if (opposite.side === 'SELL') gereken = matchQty;
  else if (tradePair.quoteAsset === 'ITEM') gereken = Math.ceil(tradePrice.mul(matchQty).toNumber());
  else return false;
  const satir = await tx.userItem.findUnique({
    where: { id: opposite.reservedItemId },
    select: { quantity: true },
  });
  return !satir || satir.quantity < gereken;
}

/**
 * REZERVE STOĞUN DÜŞÜMÜ — KOŞULLU. (2026-08-17)
 *
 * Bu dosyada üç yerde stok düşülüyordu ve üçü de `update({ where: { id } })`
 * biçimindeydi: `decrement` atomiktir ama **negatife düşmeyi engellemez.**
 * Yani stoğun var olduğunun TEK garantisi, emir açılırken yapılan rezervasyon
 * kontrolüydü — ve o kontrol bugüne dek kilitsizdi
 * (`market.deployment.service.ts`, aynı turda düzeltildi: aynı 1 birimlik stok
 * için 25 turun 24'ünde İKİ ilan birden açılabiliyordu).
 *
 * İkisi birleşince zarar "iki ilan" değil **tek birimden İKİ TESLİMAT**tı:
 * satıcının `quantity`si negatife iner, ikinci alıcı sahip olunmayan bir item
 * alır — envanter enflasyonu. Kök neden kapandı; burası ONUN ARKASINDAKİ ÇİVİ.
 *
 * ⚠ Neden `throw` güvenli: eşleştirme kuyruğu **emir başına** job koşuyor
 * (`market.deployment.worker.ts` → `job.data.orderId`), yani bir emrin
 * başarısızlığı diğerlerini kilitlemez — N-26'nın "baş-hattı tıkanması"
 * dersi burada geçerli değil. Transaction geri alınır, emir açık kalır,
 * ihlal LOGA düşer; sessizce item basmaktan sonsuz kez iyidir.
 */
async function dusRezerveStok(
  tx: TxOnly,
  userItemId: string,
  miktar: number,
  baglam: Record<string, unknown>,
): Promise<void> {
  const sonuc = await tx.userItem.updateMany({
    where: { id: userItemId, quantity: { gte: miktar } },
    data: { quantity: { decrement: miktar } },
  });
  if (sonuc.count === 0) {
    logger.error('marketplace.fill.stock_invariant_violated', { userItemId, miktar, ...baglam });
    throw new Error(`STOCK_INVARIANT_VIOLATED userItem=${userItemId} need=${miktar}`);
  }
}

/**
 * Order Book'tan karşı emirleri bulur ve eşleştirir.
 * Optimistic Concurrency Control ile çakışma önlenir.
 *
 * Batch Processing: Tek seferde en fazla 'limit' kadar emirle eşleşir.
 *
 * @param tx Prisma transaction
 * @param order Yeni oluşturulan emir
 * @param tradePair İşlem çifti
 * @param limit Tek seferde işlenecek maksimum emir sayısı (Default: 50)
 */
export async function matchOrder(
  tx: TxOnly,
  order: MarketDeployment,
  tradePair: TechNetwork,
  limit: number = 50,
): Promise<MatchResult & { hasMore: boolean }> {
  // KARAR 25 (G4) — coin ağı ayrı motora gider (adet E8, yalnız P1X); bu
  // fonksiyonun kalanı genel ağ için bayt bayt aynı kalır.
  if (coinAgi(tradePair)) {
    const r = await matchCoinOrder(tx, order, tradePair, limit);
    return {
      matchedOrders: r.matchedOrders.map(m => ({ oppositeOrderId: m.oppositeOrderId, matchedQuantity: m.matchedQuantityE8, price: m.price })),
      totalFilledQuantity: r.totalFilledQuantityE8,
      filledOrderIds: r.filledOrderIds,
      hasMore: r.hasMore,
    };
  }
  const oppositeSide: MarketDeploymentSide = order.side === 'BUY' ? 'SELL' : 'BUY';

  logger.debug('matching.engine.start', {
    orderId: order.id,
    side: order.side,
    remainingQty: order.remainingQty,
  });

  // Price filter: BUY için ucuz olanları al, SELL için pahalı olanları sat.
  // LIMIT: emir fiyatı sınırdır. MARKET: slippage sınırı (maxPrice/minPrice) varsa uygulanır
  // (FIX audit #14 — conservative: yalnız sınırı aşan karşı emirleri eler, over-spend YAPAMAZ;
  // sınır yoksa tüm fiyatlar = mevcut davranış, backward-compatible).
  let priceFilter: Prisma.MarketDeploymentWhereInput = {};
  if (order.type === 'LIMIT' && order.price) {
    priceFilter =
      order.side === 'BUY' ? { price: { lte: order.price } } : { price: { gte: order.price } };
  } else if (order.type === 'MARKET') {
    if (order.side === 'BUY' && order.maxPrice) {
      priceFilter = { price: { lte: order.maxPrice } }; // taker max ödeme sınırı
    } else if (order.side === 'SELL' && order.minPrice) {
      priceFilter = { price: { gte: order.minPrice } }; // taker min alış sınırı
    }
  }
  const now = new Date();

  // KENDİ EMRİNLE EŞLEŞME YASAĞI + BOT HİJYENİ (2026-08-05)
  //
  // Bugüne dek karşı emir seçiminde `userId` üzerinde HİÇBİR kısıt yoktu:
  //   • Bir kullanıcı kendi alışını kendi satışıyla eşleştirebiliyordu
  //     (wash trade; 24 saatlik hacim/fiyat istatistiklerini kirletir).
  //   • Bir bot başka bir botla eşleşip TAMAMEN SAHTE hacim üretebilirdi.
  // İkisi de defterin anlattığı hikâyeyi yalan yapar. Kapatıldı.
  //
  // Botun İNSANLA eşleşmesi serbest kalır — likidite zaten bunun için var:
  // botun insanın satışını alması ya da insana satması oyuncunun İSTEDİĞİ
  // şeydir. Yasaklanan, botun kendi kendine oynaması.
  const initiatorIsBot = await isBotUser(order.userId);
  const botIds = await getBotUserIds();
  const excludedUserIds = new Set<string>([order.userId]);
  if (initiatorIsBot && botIds) {
    for (const id of botIds) excludedUserIds.add(id);
  }

  // Karşı emirleri bul (en iyi fiyattan başlayarak)
  const oppositeOrders = await tx.marketDeployment.findMany({
    where: {
      techNetworkId: order.techNetworkId,
      side: oppositeSide,
      status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
      remainingQty: { gt: 0 },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      userId: { notIn: Array.from(excludedUserIds) },
      ...priceFilter,
    },
    orderBy: [
      // BUY için: En düşük fiyattan başla (best ask)
      // SELL için: En yüksek fiyattan başla (best bid)
      { price: order.side === 'BUY' ? 'asc' : 'desc' },
      // AYNI FİYATTA İNSAN ÖNCE DOLAR. Saf FIFO'da, botun emri insanınkinden
      // birkaç saniye önce girdiği için insanın emri asılı kalıyordu — yani
      // bot, oyuncunun sırasını kesiyordu. Fiyat önceliği bozulmaz; yalnız
      // eşit fiyattaki beraberlik insanın lehine çözülür.
      { user: { isBot: 'asc' } },
      { createdAt: 'asc' }, // Aynı fiyatta önce gelen önce eşleşir (FIFO)
    ],
    take: limit, // Batch limiti
  });

  const matchedOrders: MatchResult['matchedOrders'] = [];
  const filledOrderIds: string[] = [];
  let remainingQty = order.remainingQty;

  let spentForOrder = new Prisma.Decimal(0); // Accumulator for the main order's spent reservation

  for (const opposite of oppositeOrders) {
    if (remainingQty <= 0) break;

    const matchQty = Math.min(remainingQty, opposite.remainingQty);
    const tradePrice = opposite.price!; // Maker fiyatı kullanılır
    const totalDetails = tradePrice.mul(matchQty);

    // 🔴 BAYAT KARŞI EMİR PAZARI KİLİTLEYEMEZ (Blok 425a · DERSLER KARAR 130 c).
    // Rezerve satır pazar dışında azalabiliyor (ölçüm 424: ilandaki +0 Reforge'a
    // ya da hediyeye gitti). Stok düşümü aşağıda `STOCK_INVARIANT_VIOLATED` ile
    // fırlatıyor ve bütün transaction'ı geri alıyordu: alıcı düşüyor, fiyat
    // sırasında arkadaki GEÇERLİ ilanlar da satılamıyordu. Stoğu tutmayan KARŞI
    // emir sistemle iptal edilir (rezerv tek yoldan bırakılır), sıradakine geçilir.
    // Taker'ın kendi stoğu bu kapsamda değil: onun emri düşer, başkasınınki değil.
    if (await karsiEmirStokTutmuyor(tx, opposite, tradePair, matchQty, tradePrice)) {
      if (await cancelMarketDeploymentTx(tx, { ...opposite, techNetwork: tradePair }, new Date())) {
        logger.warn('marketplace.fill.stale_order_cancelled', {
          orderId: opposite.id,
          side: opposite.side,
          reservedItemId: opposite.reservedItemId,
          takerOrderId: order.id,
        });
      }
      continue;
    }

    // Update 'spent' accumulator if WE are the buyer (paying USD/Item)
    if (order.side === 'BUY') {
      spentForOrder = spentForOrder.add(totalDetails);
    }

    // ⚠️ KRİTİK: Optimistic Concurrency Control
    // Prepare data for opposite order update
    const oppositeIsFilled = opposite.remainingQty - matchQty === 0;
    const oppositeUpdateData: Prisma.MarketDeploymentUpdateManyMutationInput = {
      filledQuantity: opposite.filledQuantity + matchQty,
      remainingQty: opposite.remainingQty - matchQty,
      status: oppositeIsFilled ? MarketDeploymentStatus.FILLED : MarketDeploymentStatus.PARTIAL,
      filledAt: oppositeIsFilled ? new Date() : undefined,
    };

    // If Opposite is BUYER (maker), decrement their reservation.
    if (order.side === 'SELL') {
      // We are selling, Opposite (maker BUY) is Buying.
      // FIX (audit doğrulama — #2 false-positive): trade MAKER fiyatından eşleşir
      // (tradePrice = opposite.price, satır 86) → maker'ın reservedAmount'u (makerPrice × qty)
      // TAM tüketilir; fully-filled'da decrement sonrası 0'a iner → MAKER LEFTOVER YOK.
      // "change" yalnız TAKER'da oluşur, o da post-loop isFilled+BUY release'inde (satır ~308-326,
      // P1X+ITEM) ya da partial-MARKET'te finalizeMarketOrder'da iade edilir. Eski "dedicated
      // cleanup gerekir" notu yanıltıcıydı; rezervasyon yaşam-döngüsü eksiksiz.
      if (opposite.reservedAmount && opposite.reservedAmount.gt(0)) {
        oppositeUpdateData.reservedAmount = { decrement: totalDetails };
      }
    }

    const updated = await tx.marketDeployment.updateMany({
      where: {
        id: opposite.id,
        filledQuantity: opposite.filledQuantity, // Versiyon kontrolü
        status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
      },
      data: oppositeUpdateData,
    });

    if (updated.count === 0) continue;
    if (oppositeIsFilled) filledOrderIds.push(opposite.id);

    // ---------------------------------------------------------
    // ⚔️ TRADE EXECUTION (Missing Logic Implemented)
    // ---------------------------------------------------------

    // 1. Create Trade Record
    const trade = await tx.marketExchange.create({
      data: {
        techNetworkId: tradePair.id,
        buyerId: order.side === 'BUY' ? order.userId : opposite.userId,
        sellerId: order.side === 'SELL' ? order.userId : opposite.userId,
        buyOrderId: order.side === 'BUY' ? order.id : opposite.id,
        sellOrderId: order.side === 'SELL' ? order.id : opposite.id,
        price: tradePrice,
        quantity: matchQty,
        totalAmount: totalDetails,
      },
    });

    // 2. Transfer Assets
    const buyerId = trade.buyerId;
    const sellerId = trade.sellerId;

    // 2.1 Transfer Quote Asset (Buyer -> Seller)
    if (tradePair.quoteAsset === 'P1X') {
      // Buyer's USD is already RESERVED.
      // We need to "Spend" the reservation and "Add" to Seller.

      // Decrease Buyer's Reserved Balance (Spent)
      await withDrawFunds(
        tx,
        {
          userId: buyerId,
          amount: totalDetails,
          source: 'RESERVED',
          pool: 'TERMINAL',
        },
        {
          type: MemoryCoreTransactionType.TRADE_BUY,
          referenceId: trade.id,
          referenceType: 'MARKET_TRADE',
          description: `Market Buy Pair:${tradePair.id}`,
        },
      );

      // Increase Seller's Balance (Available)
      await depositFunds(
        tx,
        {
          userId: sellerId,
          amount: totalDetails,
          pool: 'TERMINAL',
        },
        {
          type: MemoryCoreTransactionType.TRADE_SELL,
          referenceId: trade.id,
          referenceType: 'MARKET_TRADE',
          description: `Market Sell Pair:${tradePair.id}`,
        },
      );
    } else if (tradePair.quoteAsset === 'ITEM' && tradePair.quoteItemId) {
      // Transfer Quote Item from Buyer -> Seller
      // NOT (audit doğrulama): quoteQty HEM buyer-debit HEM seller-credit'te aynı kullanılır
      // (aşağıda) → değer KORUNUR, leak YOK. Math.ceil yalnız item integer yuvarlamasıdır
      // (item-quote total fractional ise seller lehine; integer fiyat/qty'de no-op).
      const quoteQty = Math.ceil(totalDetails.toNumber());

      if (order.side === 'BUY') {
        // Buyer is current order. They have a reservation.
        if (order.reservedItemId) {
          await tx.marketItemReservation.updateMany({
            where: { marketOrderId: order.id },
            data: { consumedQuantity: { increment: quoteQty } },
          });

          await dusRezerveStok(tx, order.reservedItemId, quoteQty, {
            orderId: order.id,
            rol: 'BUY_QUOTE_current',
          });
        }
      } else {
        // Buyer is Opposite Order.
        if (opposite.reservedItemId) {
          await tx.marketItemReservation.updateMany({
            where: { marketOrderId: opposite.id },
            data: { consumedQuantity: { increment: quoteQty } },
          });

          await dusRezerveStok(tx, opposite.reservedItemId, quoteQty, {
            orderId: opposite.id,
            rol: 'BUY_QUOTE_opposite',
          });
        }
      }

      // Credit Seller (Add Item)
      // Check if seller has item entry, if not create
      // Using upsert for atomicity
      await tx.userItem.upsert({
        where: {
          user_item_unique_user_item: { userId: sellerId, itemId: tradePair.quoteItemId, level: 0 },
        },
        update: { quantity: { increment: quoteQty } },
        create: {
          userId: sellerId,
          itemId: tradePair.quoteItemId,
          quantity: quoteQty,
          // Satıcıya ödenen KARŞI PARA BİRİMİ. Gold rayında doğar (nakitle
          // gelen kopya zaten ilan edilemiyor) ⇒ `EARNED`. Rozet kavramı
          // para biriminde yok ⇒ `UNKNOWN` AÇIKÇA yazılır.
          origin: 'EARNED',
          acquisition: 'UNKNOWN',
        },
      });
    }

    // 2.2 Transfer Base Asset (Seller -> Buyer)
    // Seller has reserved the Base Item.

    // Consume Seller Reservation
    const sellOrder = order.side === 'SELL' ? order : opposite;
    if (sellOrder.reservedItemId) {
      await tx.marketItemReservation.updateMany({
        where: { marketOrderId: sellOrder.id },
        data: { consumedQuantity: { increment: matchQty } },
      });

      // Deduct from Seller Inventory
      await dusRezerveStok(tx, sellOrder.reservedItemId, matchQty, {
        orderId: sellOrder.id,
        rol: 'SELL_base',
      });
    }

    // Credit Buyer Inventory
    const teslimSatiri = await tx.userItem.upsert({
      where: {
        user_item_unique_user_item: { userId: buyerId, itemId: tradePair.baseItemId, level: 0 },
      },
      update: { quantity: { increment: matchQty } },
      create: {
        userId: buyerId,
        itemId: tradePair.baseItemId,
        quantity: matchQty,
        level: 0,
        // Alıcı bunu OYUN İÇİ parayla aldı: `origin` Gold rayı (`EARNED`),
        // ama KAZANIM İZİ satın almadır ⇒ rozet BASMAZ. Pazardan alınan
        // parça, kazanılmış parçayla ekranda aynı görünemez.
        origin: 'EARNED',
        acquisition: 'PURCHASED_GOLD',
      },
    });
    // KARAR 130 (d): iz YALNIZ YUKARI (126 a ile aynı çağrı). `create` yeni satıra
    // PURCHASED_GOLD yazıyor; mevcut satırda iz hiç güncellenmiyordu (UNKNOWN ve
    // GRANT_SUB kalıyordu). Kazanılmış iz aşağı inmez; satıcının izi geçmez.
    await kazanimIziniYukselt(tx, teslimSatiri.id, 'PURCHASED_GOLD');

    // 3. Update Trade Pair Stats
    await tx.techNetwork.update({
      where: { id: tradePair.id },
      data: {
        lastPrice: tradePrice,
      },
    });

    matchedOrders.push({
      oppositeOrderId: opposite.id,
      matchedQuantity: matchQty,
      price: tradePrice,
    });

    remainingQty -= matchQty;
  }

  const totalFilledQuantity = order.quantity - remainingQty;

  // Kendi emrimizi güncelle
  if (totalFilledQuantity > 0) {
    const isFilled = remainingQty === 0;

    const updateData: Prisma.MarketDeploymentUpdateInput = {
      filledQuantity: totalFilledQuantity,
      remainingQty: remainingQty,
      status: isFilled ? MarketDeploymentStatus.FILLED : MarketDeploymentStatus.PARTIAL,
      filledAt: isFilled ? new Date() : undefined,
    };

    // Handle Reservation Update for the Main Order
    if (order.reservedAmount && order.reservedAmount.gt(0)) {
      // Decrement by what we actually spent
      updateData.reservedAmount = { decrement: spentForOrder };

      // If Filled, Release "Change" (Leftover Reservation)
      if (isFilled && order.side === 'BUY') {
        const leftover = order.reservedAmount.minus(spentForOrder);
        if (leftover.gt(0)) {
          // Release the leftover funds from MemoryCore
          if (tradePair.quoteAsset === 'P1X') {
            await releaseFunds(
              tx,
              {
                userId: order.userId,
                amount: leftover,
                pool: 'TERMINAL',
              },
              {
                type: MemoryCoreTransactionType.RELEASE,
                referenceId: order.id,
                referenceType: 'MARKET_ORDER',
                description: 'Unused reservation return',
              },
            );
          } else if (tradePair.quoteAsset === 'ITEM' && order.reservedItemId) {
            // Release leftover Item Reservation — YALNIZ rezervasyon kaydı.
            //
            // ⚠️ ITEM rezervasyonu SOFT-lock'tur: emir açılırken `userItem.quantity`
            // DÜŞÜRÜLMEZ (market.deployment.service.ts:196-296 — sadece
            // MarketItemReservation satırı açılır, "available" = quantity − aktif
            // rezervasyon). Kullanılmayan kısmı `userItem.quantity`'ye GERİ EKLEMEK,
            // hiç düşülmemiş miktara HARD CREDIT yapar ve item BASAR
            // (limit 3 × 3 adet ⇒ rezervasyon 9, gerçek maliyet 6 ⇒ +3 item yaratılırdı;
            // limit yükseldikçe basılan miktar artar). İptal yolu da tam bu yüzden
            // item'a dokunmaz (market.deployment.service.ts:470-485) — dolum yolu artık
            // onunla tutarlı.
            //
            // Serbest bırakma için rezervasyon quantity decrement'i YETERLİDİR:
            // hold = quantity − consumedQuantity 0'a iner, item yeniden harcanabilir.
            // (P1X dalı FARKLIDIR: orada kilit HARD'dır — bakiye gerçekten
            // rezerveye taşınır — bu yüzden `releaseFunds` ŞARTTIR.)
            await tx.marketItemReservation.updateMany({
              where: { marketOrderId: order.id },
              data: { quantity: { decrement: leftover.toNumber() } },
            });
          }
          // And set Order Reservation to 0 (since we released all rest)
          updateData.reservedAmount = new Prisma.Decimal(0);
        }
      }
    }

    await tx.marketDeployment.update({
      where: { id: order.id },
      data: updateData,
    });
    if (isFilled) filledOrderIds.push(order.id);
  }

  return {
    matchedOrders,
    totalFilledQuantity,
    filledOrderIds,
    hasMore: oppositeOrders.length === limit && remainingQty > 0, // Limit kadar veri geldiyse ve hala alacak varsa devamı olabilir
  };
}

/**
 * Quote hesaplar - DB'ye yazmadan maliyet tahmini
 * Order book'u tarar, sanal toplama yapar
 *
 * @param priceCap FIX (P3): MARKET kayma (slippage) sınırı — BUY'da tavan
 *   (maxPrice), SELL'de taban (minPrice). Verilirse tahmin YALNIZ sınır içi
 *   karşı emirleri sayar; bu, `matchOrder`'ın gerçekten uyguladığı filtrenin
 *   (bu dosya, satır 56-62) AYNISIDIR → tahmin ile gerçekleşen dolum ayrışmaz.
 *   OPSİYONELDİR: geçilmediğinde defterin tamamı taranır (eski davranış,
 *   sınırsız çağrılar birebir korunur).
 */
export async function calculateQuote(
  tx: TxOnly,
  techNetworkId: string,
  side: MarketDeploymentSide,
  quantity: number,
  priceCap?: Prisma.Decimal | null,
): Promise<{
  estimatedPrice: Prisma.Decimal;
  estimatedTotal: Prisma.Decimal;
  availableQuantity: number;
  fills: Array<{ price: Prisma.Decimal; quantity: number; total: Prisma.Decimal }>;
}> {
  const oppositeSide: MarketDeploymentSide = side === 'BUY' ? 'SELL' : 'BUY';
  const now = new Date();

  // FIX (P3): kayma sınırı tahmine de uygulanır — matchOrder ile AYNI koşul.
  const priceFilter: Prisma.MarketDeploymentWhereInput = priceCap
    ? { price: side === 'BUY' ? { lte: priceCap } : { gte: priceCap } }
    : {};

  const oppositeOrders = await tx.marketDeployment.findMany({
    where: {
      techNetworkId,
      side: oppositeSide,
      status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
      remainingQty: { gt: 0 },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      ...priceFilter,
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
