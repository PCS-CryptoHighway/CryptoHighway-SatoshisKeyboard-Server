import {
  MarketDeployment,
  MarketDeploymentSide,
  MarketDeploymentStatus,
  MarketDeploymentType,
  MarketItemReservationStatus,
  NotificationTopic,
  Prisma,
  TechNetworkStatus,
  MemoryCoreTransactionType,
} from '@prisma/client';
import prisma from '../../../core/config/db';
import { assertLinkedAccount } from '../../user/account-link.guard';
import logger from '../../../core/config/logger';
import { tickQuest } from '../../quest/quest.service';
import { tickSeasonXp } from '../../season/season.service';
import { tickEventScore } from '../../events/events.service';
import { tickOrderContribution } from '../../orders/orders.service';
import { openStandAttempt, tickTme } from '../../tme/tme.service';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import {
  createMarketOrderCommandSchema,
  cancelMarketOrderCommandSchema,
  marketBuyCommandSchema,
  marketSellCommandSchema,
} from './market.deployment.schema';
import {
  MarketOrderView,
  MarketQuoteResult,
  MarketSnapshotView,
  OrderBookEntry,
} from './market.deployment.types';
import { calculateQuote } from '../engine/matching.engine';
import { calculateCoinQuote } from '../engine/coin-matching.engine';
import {
  coinAdediniCoz,
  coinAgi,
  coinAsgariTutariniDenetle,
  coinFiyatBandiniDenetle,
  coinTutariP1x,
  emirMiktarYerel,
  genelAdediCoz,
  gorunumAdedi,
  tabandanCoinMetni,
} from '../coin-emri';
import { reserveFunds, releaseFunds } from '../../memoryCore/memoryCore.service';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/deployment-by';
import { buildWhere } from '../../../utils/filter-parser';
import { VENDOR_ID } from '../vendor/vendor-liquidity.config';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { MARKET_ORDER_CURSOR_DEFAULTS, MARKET_ORDER_SORT_CFG } from './market.deployment.config';
import { marketOrderQueue } from './market.deployment.queue';
import { sendNotificationEvent } from '../../notification/notification.queue';
import { validate } from '../../../utils/validate';
import { skAktarimKapisi } from '../../user/item/user.item.service';
import { seferAcikKapisi } from '../../sefer/sefer.service';

type MarketDeploymentWithTechNetwork = Prisma.MarketDeploymentGetPayload<{
  include: { techNetwork: true };
}>;

type MarketDeploymentView = MarketOrderView;

const buildUnexpiredOpenOrderWhere = (now: Date, coin = false): Prisma.MarketDeploymentWhereInput => ({
  status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
  // KARAR 25 — coin emrinde kalan `remainingQtyE8`de (int4 0'a kilitli).
  ...(coin ? { remainingQtyE8: { gt: 0n } } : { remainingQty: { gt: 0 } }),
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

/**
 * Limit Order oluşturur (BUY veya SELL)
 */
export async function createMarketDeployment(cmd: unknown): Promise<{ data: MarketDeploymentView }> {
  try {
    const data = validate(createMarketOrderCommandSchema, cmd);
    // MİSAFİR B4 — misafir marketplace emri AÇAMAZ; eşleşme yalnız emirler
    // arasında olduğu için karşı taraf da OLAMAZ. Anonim kimlik e-postasız,
    // OTP'siz ve scriptlenebilir: bu kapı "çiftlik hesap → item → ana hesap"
    // hattının tek yapısal kesiği. LIMIT + MARKET (buy/sell) tek boğazdan
    // geçer — kapı yalnız burada. Bugün no-op (misafir yok).
    await assertLinkedAccount(data.userId);
    logger.debug('marketOrder.create.start', data);
    const result = await prisma.$transaction(async tx => {
      // 1) TradePair kontrolü
      const tradePair = await tx.techNetwork.findUnique({
        where: { id: data.techNetworkId },
        include: { baseItem: true, quoteItem: true },
      });

      if (!tradePair || tradePair.status !== TechNetworkStatus.ACTIVE) {
        throw new HttpError(404, 'Trade pair not found or inactive');
      }

      // 1b) KARAR 25 (G4) — COİN AĞI: adet METİN → taban birim (bigint, E8
      // sütunları); genel ağda adet tamsayı `number`, bayt bayt eski. Coin
      // ağı yalnız sanal $ (P1X): ITEM quote'lu coin ağını DB zaten reddeder,
      // burada da sessiz geçiş yok. `adet` coin emrinde 0'dır (int4 kilidi).
      const coin = coinAgi(tradePair);
      if (coin && tradePair.quoteAsset !== 'P1X') {
        throw new HttpError(409, 'Coins trade only against virtual $', undefined, 'COIN_RAIL_NOT_OPEN');
      }
      const tabanE8 = coin ? coinAdediniCoz(data.quantity, tradePair) : null;
      const adet = coin ? 0 : genelAdediCoz(data.quantity);
      // 1c) KARAR 27 (b) — asgari emir: miktar × CANLI fiyat ≥ 500 P1X (5 $),
      // yalnız kabulde (kısmi dolum kalanı geçerli). Tik yoksa 409 PRICE_OFFLINE.
      const coinReferansi = coin
        ? await coinAsgariTutariniDenetle(tradePair.baseItem.coinSymbol ?? '', tabanE8!)
        : null;

      // 2) LIMIT order için fiyat zorunlu
      if (data.type === 'LIMIT' && !data.price) {
        throw new HttpError(400, 'Price is required for LIMIT orders');
      }

      // 2a) h.31 — coin LIMIT fiyatı canlı Binance bandında (BA57ZPK3); referans
      // asgari tutarla AYNI tik. Genel ağ (canlı fiyatsız eşya) bantsız.
      if (coinReferansi && data.type === 'LIMIT') {
        coinFiyatBandiniDenetle(data.side, new Prisma.Decimal(data.price!), coinReferansi);
      }

      // 2b) 🔴 P1X PARİTESİNDE FİYAT TAMSAYIDIR (2026-08-21, envanter [463])
      //
      // P1X bakiyesi `numeric(36, 0)` — yani sahip olunabilecek en küçük birim
      // 1 P1X. 0,5 P1X'lik bir fiyat ekonomide TEMSİL EDİLEMEZ; Postgres onu
      // sessizce yuvarlar (hata vermez) ve rezerv/iade asimetrisi PARA BASAR:
      // ölçüldü, 0.5×1 emri açıp iptal etmek bakiyeyi 10.000 → 10.002 yapıyordu.
      //
      // Kontrol BİRİM fiyat üzerinde, toplam üzerinde DEĞİL — çünkü kısmi dolum
      // birim birim olur: 0,5 × 2 = 1 (toplam tamsayı) ama tek adetlik bir dolum
      // yine 0,5 harcar. Toplamı denetlemek kapıyı kısmi dolumda açık bırakırdı.
      //
      // ITEM pariteleri KAPSAM DIŞI: orada ödeme item'la yapılır ve yol zaten
      // `Math.ceil` ile tamsayıya çekilir (tests/marketplace INV-5) — bu, o
      // çözümün P1X ikizidir.
      //
      // ⚠ `TechNetwork.pricePrecision` bu işi yapıyor SANILABİLİR ama yapmıyor:
      // alan 12 yerde YAZILIYOR, hiçbir doğrulama yolunda OKUNMUYOR (ölçüldü).
      // İlan edilmiş ama uygulanmayan bir sözleşmeydi.
      // Coin ağında birim fiyat P1X/coin'dir ve tamsayı olmak ZORUNDA DEĞİLDİR
      // (JUP $0,3283 = 32,83 P1X): rezerv ve dolum `coinTutariP1x` ile daima
      // tamsayı P1X'e YUKARI yuvarlanır — bütünlük toplamda korunur.
      if (tradePair.quoteAsset === 'P1X' && !coin) {
        for (const [alan, deger] of [
          ['price', data.price],
          ['maxPrice', data.maxPrice],
          ['minPrice', data.minPrice],
        ] as const) {
          if (deger && !deger.isInteger()) {
            throw new HttpError(
              400,
              `${alan} must be a whole number of virtual cents on this pair (received ${deger.toString()})`,
              undefined,
              'P1X_PRICE_NOT_INTEGER',
            );
          }
        }
      }

      // 3) Minimum miktar kontrolü (coin ağında `coinAdediniCoz` E8 asgarisini denetledi)
      if (!coin && adet < tradePair.minQuantity) {
        throw new HttpError(400, `Minimum quantity is ${tradePair.minQuantity}`);
      }

      const orderExpiresAt = data.type === 'LIMIT' ? (data.expiresAt ?? null) : null;
      if (data.type === 'LIMIT' && orderExpiresAt && orderExpiresAt.getTime() <= Date.now()) {
        throw new HttpError(400, 'expiresAt must be in the future');
      }

      let reservedItemId: string | undefined;
      let reservedAmount: Prisma.Decimal | undefined;

      // 4) Rezervasyonlar
      if (data.side === 'SELL') {
        // SELL: Kullanıcının item'ı olmalı ve rezerve edilmeli
        const userItem = await tx.userItem.findFirst({
          where: {
            userId: data.userId,
            itemId: tradePair.baseItemId,
            level: 0, // Only level 0 items can be traded on marketplace
            ...(coin ? { quantityE8: { gte: tabanE8! } } : { quantity: { gte: adet } }),
          },
          include: { item: { select: { itemCode: true } } },
        });

        if (!userItem) {
          throw new HttpError(409, 'Insufficient item quantity', undefined, 'INSUFFICIENT_ITEMS');
        }

        // 🔴 NAKİT RAYI — KAPI ÜÇ YERDE VARDI, DÖRDÜNCÜSÜNDE YOKTU (2026-09-09).
        //
        // `store.item.service.ts:53` bu kapıyı gerekçesiyle taşıyor: *"Gold'a
        // çevrilebilseydi, oyun içi para gerçek paraya BAĞLANIRDI: kimse Gold
        // satın almak zorunda kalmaz, herkes paketten alıp pazarda bozdurur."*
        // Aynı kapı `user.item.service.ts:548` ve `v3-exchange/exchange.service.ts:89`
        // içinde de var. BURADA YOKTU — ve burası vitrinin fiilen kullandığı
        // ilan yolu (`POST /marketplace/deployments`).
        //
        // Zincir ölçüldü ve kapalıydı: IAP TOPUP `addItemToUserWithQuantity(...,
        // level 0, 'PURCHASE', ...)` ile GOLD'u bir `UserItem` SATIRI olarak
        // yazıyor · tohumda `tradepair-gold-usd` çifti var (baseItem GOLD,
        // quoteAsset **P1X**) · yukarıdaki sorgu yalnız `{userId, itemId,
        // level: 0, quantity}` soruyor. Yani gerçek parayla alınan GOLD, P1X
        // karşılığı satılığa çıkabiliyordu: NAKİT → P1X.
        //
        // ⚠ VE KUSURU EN İYİ ANLATAN ŞEY KODUN KENDİ YORUMUYDU. `purchase.service.ts`
        // tam bu satırda şöyle diyor: *"nakitle gelir AMA store.item.service GOLD'un
        // listelenmesini ZATEN mutlak yasaklıyor, **yani ray oradan geçmiyor**"* —
        // cümle bir yolu denetleyip TÜM yollar hakkında hüküm veriyor. Bir kapının
        // bir yerde durması, ikizinde durduğu anlamına gelmez
        // ([[feedback_ikiz_ekran]], [[feedback_muhur_kapsami_tiptir]]).
        //
        // Kapsam AYNI ve dar tutulur: yasaklanan sınıf değil KÖKEN. Dürüstçe
        // düşmüş (drop) bir kopyanın ilanı serbest kalır — `lfa.drop.ts` havuzu
        // tüm aktif Item tablosundan seçtiği için sınıfı yasaklamak, kuralın
        // korumadığı bir hakkı alırdı.
        if (userItem.origin === 'PURCHASE') {
          throw new HttpError(
            400,
            'Purchased items cannot be listed on the market',
            undefined,
            'PURCHASED_ITEM_NOT_TRADABLE',
          );
        }
        // SK klavye/Master/kozmetik ilan edilemez — erken cevap (DERSLER KARAR 46).
        skAktarimKapisi(userItem.item.itemCode);
        await seferAcikKapisi(tx, userItem.id); // KARAR 126 b: yoldaki parça satılığa çıkmaz

        // 🔴 SATIR KİLİDİ — ÖLÇÜLDÜ (2026-08-17). Aşağıdaki "oku-hesapla-yaz"
        // dizisi bir transaction İÇİNDE olmakla korunmuş DEĞİLDİ: PostgreSQL'in
        // varsayılan READ COMMITTED izolasyonunda iki eşzamanlı istek de
        // rezervasyon toplamını 0 okur, ikisi de "yer var" der, ikisi de yazar.
        // Ölçüm: aynı 1 birimlik stok için iki eşzamanlı ilan → 25 turun 24'ünde
        // İKİSİ DE 201 ve veritabanında AYNI STOK İÇİN 2 AÇIK İLAN. Yani envanter
        // iki kez satılığa çıkıyordu; ikinci alıcıya teslim edilecek mal yok.
        //
        // ⚠ Bunu yıllarca gizleyen şey Prisma BAĞLANTI HAVUZUYDU: süreçteki İLK
        // eşzamanlı çift, havuzda tek bağlantı olduğu için sırayla koşar ve doğru
        // sonucu verir. `tests/store/store.item.test.ts`in yarış testi izole
        // koşuda tam bu yüzden geçiyor, tam süitte (havuz ısınmışken) kırılıyordu
        // — "kararsız test" diye taşınan şey, aralıklı olarak DOĞRU bir testti.
        //
        // Çözüm depoda ZATEN yazılı: `user.item.service.ts:351` aynı tabloyu aynı
        // gerekçeyle kilitliyor ("Serialize reservations per user item to prevent
        // concurrent double-listing") — ama o kilit UserItemReservation yolunda;
        // vitrinin fiilen kullandığı marketplace yolunda yoktu. İkinci transaction
        // burada BEKLER, birincisi commit edince rezervasyonu GÖRÜR ve 409 alır.
        await tx.$queryRaw`SELECT id FROM "UserItem" WHERE id = ${userItem.id} FOR UPDATE`;

        // Mevcut market rezervasyonlarını kontrol et
        const existingReservations = await tx.marketItemReservation.aggregate({
          where: {
            userItemId: userItem.id,
            status: MarketItemReservationStatus.ACTIVE,
          },
          _sum: { quantity: true, consumedQuantity: true, quantityE8: true, consumedQuantityE8: true },
        });

        if (coin) {
          // KARAR 25 — coin satırında kullanılabilir = quantityE8 − (rezerve − tüketilen) E8
          const reservedE8 =
            (existingReservations._sum.quantityE8 ?? 0n) -
            (existingReservations._sum.consumedQuantityE8 ?? 0n);
          const availableE8 = (userItem.quantityE8 ?? 0n) - reservedE8;
          if (availableE8 < tabanE8!) {
            throw new HttpError(
              409,
              'Insufficient available quantity',
              { available: tabandanCoinMetni(availableE8 < 0n ? 0n : availableE8) },
              'INSUFFICIENT_AVAILABLE_ITEMS',
            );
          }
        } else {
          const reservedQty =
            (existingReservations._sum.quantity ?? 0) -
            (existingReservations._sum.consumedQuantity ?? 0);
          const availableQty = userItem.quantity - reservedQty;

          if (availableQty < adet) {
            throw new HttpError(
              409,
              'Insufficient available quantity',
              undefined,
              'INSUFFICIENT_AVAILABLE_ITEMS',
            );
          }
        }

        reservedItemId = userItem.id;
      } else {
        // BUY: quoteAsset'e göre USD veya Item rezerve et
        if (tradePair.quoteAsset === 'P1X') {
          // USD ile ödeme
          if (data.type === 'LIMIT' && data.price) {
            // USD Rezerve et — coin ağında tamsayı P1X'e YUKARI (KARAR 25(d))
            const totalAmount = coin ? coinTutariP1x(tabanE8!, data.price) : data.price.mul(adet);
            await reserveFunds(
              tx,
              {
                userId: data.userId,
                amount: totalAmount,
                pool: 'TERMINAL',
              },
              {
                type: MemoryCoreTransactionType.RESERVE,
                referenceType: 'MARKET_ORDER_CREATE',
                description: `Reserve for ${data.side} ${tradePair.baseItem.itemCode}/${tradePair.quoteItem?.itemCode ?? 'P1X'}`,
              },
            );
            reservedAmount = totalAmount;
          }
          // MARKET order için quote hesaplayıp rezerve edeceğiz
          if (data.type === 'MARKET') {
            // FIX (P3): tahmin, eşleştirmenin GERÇEKTEN uygulayacağı kayma sınırını
            // yansıtır (matching.engine.ts:56-62) → sınır üstü ask'ler sayılmaz.
            const priceCap = data.maxPrice ?? null;
            const quote = coin
              ? await calculateCoinQuote(tx, data.techNetworkId, data.side, tabanE8!, priceCap)
              : await calculateQuote(tx, data.techNetworkId, data.side, adet, priceCap);
            // FIX (P2): rezerv, sınır içinde harcanabilecek AZAMİ tutarı AŞAMAZ.
            // Sınırlı tarama zaten bunu garanti eder; clamp ikinci bir emniyet
            // kemeridir (tarama sınırı bir gün kaybolsa bile kilit maxPrice×qty'yi
            // geçemez). Sınır yoksa davranış birebir eskisi gibi kalır.
            const capTotal = priceCap
              ? coin
                ? coinTutariP1x(tabanE8!, priceCap)
                : priceCap.mul(adet)
              : null;
            const reserveAmount =
              capTotal && quote.estimatedTotal.gt(capTotal) ? capTotal : quote.estimatedTotal;
            // Sınır içinde satıcı yoksa tahmin 0 → `reserveFunds` şeması 0'ı
            // reddeder ve catch onu 500'e çevirirdi. ITEM-quote ikiziyle aynı
            // 409; rezervden ÖNCE → para/rezerv hiç kıpırdamaz. Coin ağında
            // (`calculateCoinQuote`) boş defter `availableQuantityE8 = 0n` ve
            // toplam 0 üretir — aynı kapı (dalga 2 birleşimi).
            const satilabilir =
              'availableQuantityE8' in quote ? quote.availableQuantityE8 > 0n : quote.availableQuantity > 0;
            if (!satilabilir || !reserveAmount.gt(0)) {
              throw new HttpError(409, 'Not enough sell orders in market');
            }
            // Market buy için tahmini tutar rezerve edilir
            await reserveFunds(
              tx,
              {
                userId: data.userId,
                amount: reserveAmount,
                pool: 'TERMINAL',
              },
              {
                type: MemoryCoreTransactionType.RESERVE,
                referenceType: 'MARKET_ORDER_CREATE',
                description: `Reserve for Market ${data.side} ${tradePair.baseItem.itemCode}/${
                  tradePair.quoteItem?.itemCode ?? 'P1X'
                }`,
              },
            );
            reservedAmount = reserveAmount;
          }
        } else {
          // ITEM ile ödeme (örn: GOLD ile SILVER almak)
          if (!tradePair.quoteItemId) {
            throw new HttpError(400, 'Quote item not configured for this pair');
          }

          // Quote item miktarını hesapla
          let quoteItemQuantity: number;
          if (data.type === 'LIMIT' && data.price) {
            // price = kaç quote item per base item
            quoteItemQuantity = Math.ceil(data.price.mul(adet).toNumber());
          } else {
            // MARKET order için quote hesapla — FIX (P3): kayma sınırı burada da
            // geçerlidir (ITEM-quote takasında da eşleştirme sınırı uygular).
            const quote = await calculateQuote(
              tx,
              data.techNetworkId,
              'BUY',
              adet,
              data.maxPrice ?? null,
            );
            if (quote.availableQuantity < adet) {
              throw new HttpError(409, 'Not enough sell orders in market');
            }
            quoteItemQuantity = Math.ceil(quote.estimatedTotal.toNumber());
          }

          // Kullanıcının quote item'ı var mı kontrol et
          const buyerQuoteItem = await tx.userItem.findFirst({
            where: {
              userId: data.userId,
              itemId: tradePair.quoteItemId,
              level: 0, // Only level 0 items can be used as quote currency
              quantity: { gte: quoteItemQuantity },
            },
          });

          if (!buyerQuoteItem) {
            throw new HttpError(
              409,
              `Insufficient ${tradePair.quoteItem?.name ?? 'quote item'} quantity`,
              undefined,
              'INSUFFICIENT_QUOTE_ITEMS',
            );
          }

          // 🔴 SATIR KİLİDİ — SELL dalındaki yarışın BUY+ITEM ikizi. Aynı
          // oku-hesapla-yaz dizisi, aynı READ COMMITTED açığı: iki eşzamanlı BUY
          // emri aynı quote item'ı iki kez rezerve edebilirdi. Gerekçenin tamamı
          // SELL dalındaki mühürde. ([[feedback-no-defer]] — ikiz kırık aynı
          // turda kapanır, "sonra bakarız" listesine yazılmaz.)
          await tx.$queryRaw`SELECT id FROM "UserItem" WHERE id = ${buyerQuoteItem.id} FOR UPDATE`;

          // Mevcut rezervasyonları kontrol et
          const existingReservations = await tx.marketItemReservation.aggregate({
            where: {
              userItemId: buyerQuoteItem.id,
              status: MarketItemReservationStatus.ACTIVE,
            },
            _sum: { quantity: true, consumedQuantity: true },
          });

          const reservedQty =
            (existingReservations._sum.quantity ?? 0) -
            (existingReservations._sum.consumedQuantity ?? 0);
          const availableQty = buyerQuoteItem.quantity - reservedQty;

          if (availableQty < quoteItemQuantity) {
            throw new HttpError(
              409,
              `Insufficient available ${tradePair.quoteItem?.name ?? 'quote item'} quantity`,
              undefined,
              'INSUFFICIENT_AVAILABLE_QUOTE_ITEMS',
            );
          }

          reservedItemId = buyerQuoteItem.id;
          reservedAmount = new Prisma.Decimal(quoteItemQuantity);
        }
      }

      // 5) Order oluştur
      const order = await tx.marketDeployment.create({
        data: {
          userId: data.userId,
          techNetworkId: data.techNetworkId,
          side: data.side as MarketDeploymentSide,
          type: data.type as MarketDeploymentType,
          status: MarketDeploymentStatus.OPEN,
          price: data.price ?? null,
          quantity: adet,
          filledQuantity: 0,
          remainingQty: adet,
          // KARAR 25 — coin emrinde E8 üçlüsü dolu, int4 üçlüsü 0 (DB CHECK)
          quantityE8: tabanE8,
          filledQuantityE8: coin ? 0n : null,
          remainingQtyE8: tabanE8,
          expiresAt: orderExpiresAt,
          reservedItemId: reservedItemId ?? null,
          reservedAmount: reservedAmount ?? null,
          // FIX (audit #14): MARKET slippage sınırlarını persist et (async worker matcher okur).
          maxPrice: data.maxPrice ?? null,
          minPrice: data.minPrice ?? null,
        },
      });

      // 5.1) SELL için base item reservation oluştur
      if (data.side === 'SELL' && reservedItemId) {
        await tx.marketItemReservation.create({
          data: {
            userId: data.userId,
            itemId: tradePair.baseItemId,
            userItemId: reservedItemId,
            marketOrderId: order.id,
            quantity: adet,
            consumedQuantity: 0,
            quantityE8: tabanE8,
            consumedQuantityE8: coin ? 0n : null,
            status: MarketItemReservationStatus.ACTIVE,
          },
        });
      }

      // 5.2) BUY + ITEM quote için quote item reservation oluştur
      if (
        data.side === 'BUY' &&
        tradePair.quoteAsset === 'ITEM' &&
        reservedItemId &&
        tradePair.quoteItemId
      ) {
        await tx.marketItemReservation.create({
          data: {
            userId: data.userId,
            itemId: tradePair.quoteItemId,
            userItemId: reservedItemId,
            marketOrderId: order.id,
            quantity: reservedAmount?.toNumber() ?? 0,
            consumedQuantity: 0,
            status: MarketItemReservationStatus.ACTIVE,
          },
        });
      }

      // 6) Matching Engine'i çağır - ASYNC WORKER'a DEVRET
      // const matchResult = await matchOrder(tx, order, tradePair);
      // Eski senkron yapı yerine queue'ya ekliyoruz.
      // Notification veya Trade işlemleri Worker tarafında yapılacak.

      return await tx.marketDeployment.findUnique({ where: { id: order.id } });
    });

    if (!result) {
      throw new HttpError(500, 'Order creation failed');
    }

    // Queue'ya ekle
    await marketOrderQueue.add('match-order', {
      orderId: result.id,
      techNetworkId: result.techNetworkId,
    });

    logger.info('marketOrder.create.success', { orderId: result.id });

    // Dalga 11 (FAZ-2 quest) — MARKET emri anında dolan trade'dir: quest
    // tick'i fire-and-forget (flag kapalıyken servis içinde no-op; hata
    // asla trade yoluna taşmaz). LIMIT emirleri fill anında sayılmaz (v1).
    if (result.type === 'MARKET') {
      void tickQuest(result.userId, 'TRADE_COMPLETE');
      void tickSeasonXp(result.userId, 'TRADE_COMPLETE'); // FAZ-3 HXP (no-op if off)
      void tickEventScore(result.userId, 'TRADE_COMPLETE'); // FAZ-4 tournament (no-op if off)
      void tickOrderContribution(result.userId, 'TRADE_COMPLETE'); // Orders katkı (no-op if off)
      // TRUE MIND (TME) — MOVEMENT: Terminal al-sat TAMAMLANIŞI. LIMIT emrinin
      // DOLMASI MOVEMENT değildir (belge §12 madde 8) — bu yüzden yalnız
      // MARKET dalında. Fire-and-forget, transaction DIŞINDA (post-commit).
      void tickTme(result.userId, 'TRADE_COMPLETE');
    }

    if (result.type === 'LIMIT') {
      // TRUE MIND · THE STANDING (v5 §6.4) — TEK KABLO NOKTASI.
      //
      // Duruş kanıtı bir LIMIT emrinin AÇILIŞINDAN doğar; iptal yoluna,
      // expiry job'a ve matcher worker'a HİÇ dokunulmaz. Önceki denemenin
      // sonucu TEMBEL çözülür (satır terminal olduktan SONRA okunur), böylece
      // "iptal anında elimizdeki nesneden filled oku" yarışı yapısal olarak
      // yok edilir.
      //
      // Fire-and-forget ve hata YUTULUR: duruş defteri bir emrin açılmasını
      // asla engelleyemez. Çift karanlık (TME_ENABLED && TME_STAND_ENABLED)
      // servisin İÇİNDE denetlenir — kapalıyken hiçbir satır doğmaz.
      void openStandAttempt(
        result.userId,
        {
          id: result.id,
          type: result.type,
          price: result.price,
          reservedAmount: result.reservedAmount,
          reservedItemId: result.reservedItemId,
          techNetworkId: result.techNetworkId,
          createdAt: result.createdAt,
        },
      );

      void sendNotificationEvent({
        userId: result.userId,
        topic: NotificationTopic.MARKETPLACE,
        templateKey: 'marketplace_order_created',
        data: {
          orderId: result.id,
          techNetworkId: result.techNetworkId,
          side: result.side,
          // KARAR 52 (i): adet cihazın dilinde (dize korunur, float yok).
          quantity: emirMiktarYerel(result),
          price: result.price?.toString() ?? '',
          expiresAt: result.expiresAt?.toISOString() ?? 'never',
        },
      }).catch(error => {
        logger.error('marketOrder.create.notification.failed', { orderId: result.id, error });
      });
    }

    return {
      data: mapOrderToView(result),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * Order iptal eder
 */
export async function cancelMarketDeployment(cmd: unknown): Promise<void> {
  try {
    const data = validate(cancelMarketOrderCommandSchema, cmd);
    logger.debug('marketOrder.cancel.start', data);

    const order = await prisma.marketDeployment.findUnique({
      where: { id: data.orderId },
      include: { techNetwork: true },
    });

    if (!order) {
      throw new HttpError(404, 'Order not found');
    }

    if (order.status === 'FILLED' || order.status === 'CANCELLED') {
      throw new HttpError(409, `Order is already ${order.status.toLowerCase()}`);
    }

    if (order.userId !== data.userId) {
      throw new HttpError(403, 'You can only cancel your own orders');
    }

    const cancelledAt = new Date();
    const cancelled = await prisma.$transaction(tx => cancelMarketDeploymentTx(tx, order, cancelledAt));
    if (!cancelled) {
      throw new HttpError(409, 'Order is already closed');
    }

    logger.info('marketOrder.cancel.success', { orderId: order.id });
    void sendNotificationEvent({
      userId: order.userId,
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'marketplace_order_cancelled',
      data: {
        orderId: order.id,
        techNetworkId: order.techNetworkId,
        side: order.side,
        quantity: emirMiktarYerel(order),
        cancelledAt: cancelledAt.toISOString(),
      },
    }).catch(error => {
      logger.error('marketOrder.cancel.notification.failed', { orderId: order.id, error });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * System-level cancel (e.g. expiration job)
 */
export async function cancelMarketDeploymentBySystem(
  orderId: string,
  cancelledAt: Date = new Date(),
): Promise<boolean> {
  try {
    const order = await prisma.marketDeployment.findUnique({
      where: { id: orderId },
      include: { techNetwork: true },
    });

    if (!order) return false;
    if (order.status === 'FILLED' || order.status === 'CANCELLED') return false;

    const cancelled = await prisma.$transaction(tx => cancelMarketDeploymentTx(tx, order, cancelledAt));
    if (cancelled) {
      logger.info('marketOrder.cancel.system.success', { orderId: order.id });
    }
    return cancelled;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

async function cancelMarketDeploymentTx(
  tx: Prisma.TransactionClient,
  order: MarketDeploymentWithTechNetwork,
  cancelledAt: Date,
): Promise<boolean> {
  const claim = await tx.marketDeployment.updateMany({
    where: {
      id: order.id,
      status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
    },
    data: {
      status: MarketDeploymentStatus.CANCELLED,
      cancelledAt,
    },
  });

  if (claim.count === 0) {
    return false;
  }

  // BUY side reservation cleanup
  if (order.side === 'BUY' && order.reservedAmount) {
    if (order.techNetwork.quoteAsset === 'P1X') {
      // reservedAmount field already represents currently locked (remaining) amount.
      // On cancel, release all remaining reservation back to available balance.
      if (order.reservedAmount.gt(0)) {
        await releaseFunds(
          tx,
          {
            userId: order.userId,
            amount: order.reservedAmount,
            pool: 'TERMINAL',
          },
          {
            type: MemoryCoreTransactionType.RELEASE,
            referenceType: 'MARKET_ORDER_CANCEL',
            referenceId: order.id,
            description: 'Market order cancelled — remaining reservation released',
          },
        );
      }
    } else {
      // NOT (audit doğrulama): ITEM rezervasyonu SOFT-lock'tur — oluştururken userItem.quantity
      // DÜŞÜRÜLMEZ, sadece marketItemReservation ile takip edilir (available = quantity − aktif
      // rezervasyon). İptalde CANCELLED yapmak item'ı tekrar available kılar (geri-ekleme
      // GEREKMEZ). P1X ise hard-lock (balance'ta reserve) → releaseFunds ile geri verilir. İki
      // farklı mekanizma, ikisi de doğru ('iptalde sadece P1X doğru' audit'i false-positive).
      await tx.marketItemReservation.updateMany({
        where: {
          marketOrderId: order.id,
          status: MarketItemReservationStatus.ACTIVE,
        },
        data: {
          status: MarketItemReservationStatus.CANCELLED,
        },
      });
    }
  }

  // SELL side base-item reservation cleanup
  if (order.side === 'SELL') {
    await tx.marketItemReservation.updateMany({
      where: {
        marketOrderId: order.id,
        status: MarketItemReservationStatus.ACTIVE,
      },
      data: {
        status: MarketItemReservationStatus.CANCELLED,
      },
    });
  }

  return true;
}

/**
 * Market Buy - En ucuzdan anında al
 */
export async function marketBuy(cmd: unknown): Promise<{ data: MarketDeploymentView }> {
  const data = validate(marketBuyCommandSchema, cmd);
  return createMarketDeployment({
    ...data,
    side: 'BUY',
    type: 'MARKET',
  });
}

/**
 * Market Sell - En pahalıdan anında sat
 */
export async function marketSell(cmd: unknown): Promise<{ data: MarketDeploymentView }> {
  const data = validate(marketSellCommandSchema, cmd);
  return createMarketDeployment({
    ...data,
    side: 'SELL',
    type: 'MARKET',
  });
}

/**
 * Quote hesaplar (DB'ye yazmadan maliyet tahmini)
 */
export async function getMarketQuote(
  techNetworkId: string,
  side: MarketDeploymentSide,
  /** Genel ağda tamsayı (sayı ya da "3"); coin ağında coin METNİ ("0.5") — ağ karar verir. */
  quantity: number | string,
  /**
   * FIX (P3): oyuncunun kayma sınırı (BUY→maxPrice, SELL→minPrice). Verilirse
   * tahmin yalnız sınır içi defteri sayar → oyuncuya gösterilen sayı, emri
   * verdiğinde GERÇEKLEŞECEK dolumla aynı olur. Opsiyonel: sınırsız çağrılar
   * (ör. store.item.service proxy'si) birebir eski sonucu alır.
   */
  priceCap?: Prisma.Decimal | string | null,
): Promise<MarketQuoteResult> {
  try {
    logger.debug('marketOrder.quote.start', { techNetworkId, side, quantity, priceCap });

    const cap =
      priceCap === undefined || priceCap === null || priceCap === ''
        ? null
        : new Prisma.Decimal(priceCap);

    const quote = await prisma.$transaction(async tx => {
      const tradePair = await tx.techNetwork.findUnique({ where: { id: techNetworkId } });
      if (!tradePair || tradePair.status !== TechNetworkStatus.ACTIVE) {
        throw new HttpError(404, 'Trade pair not found or inactive');
      }

      if (coinAgi(tradePair)) {
        // KARAR 25 — coin ağı: adet metin → E8; tutarlar tamsayı P1X (yukarı); çıktı METİN.
        const tabanE8 = coinAdediniCoz(quantity, tradePair);
        const q = await calculateCoinQuote(tx, techNetworkId, side, tabanE8, cap);
        return {
          quantity: tabandanCoinMetni(tabanE8) as number | string,
          estimatedPrice: q.estimatedPrice,
          estimatedTotal: q.estimatedTotal,
          availableQuantity: tabandanCoinMetni(q.availableQuantityE8) as number | string,
          fills: q.fills.map(f => ({ price: f.price, quantity: tabandanCoinMetni(f.quantityE8) as number | string, total: f.total })),
        };
      }
      // Genel ağ: sorgu dizesinden gelen "3" tamsayıya çözülür; "0.5" 400.
      const adet = genelAdediCoz(typeof quantity === 'string' ? Number(quantity) : quantity);
      const q = await calculateQuote(tx, techNetworkId, side, adet, cap);
      return {
        quantity: adet as number | string,
        estimatedPrice: q.estimatedPrice,
        estimatedTotal: q.estimatedTotal,
        availableQuantity: q.availableQuantity as number | string,
        fills: q.fills.map(f => ({ price: f.price, quantity: f.quantity as number | string, total: f.total })),
      };
    });

    return {
      techNetworkId,
      side,
      quantity: quote.quantity,
      estimatedPrice: quote.estimatedPrice.toString(),
      estimatedTotal: quote.estimatedTotal.toString(),
      availableQuantity: quote.availableQuantity,
      fills: quote.fills.map(f => ({
        price: f.price.toString(),
        quantity: f.quantity,
        total: f.total.toString(),
      })),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * Market Snapshot (UI polling için)
 */
export async function getMarketSnapshot(techNetworkId: string): Promise<MarketSnapshotView> {
  try {
    logger.debug('marketOrder.snapshot.start', { techNetworkId });

    const tradePair = await prisma.techNetwork.findUnique({
      where: { id: techNetworkId },
      include: { baseItem: true },
    });

    if (!tradePair) {
      throw new HttpError(404, 'Trade pair not found');
    }

    const now = new Date();
    // KARAR 25 — coin ağında defter `remainingQtyE8` toplar ve METİN döner.
    const coin = coinAgi(tradePair);

    // Order book aggregation
    const [bids, asks] = await Promise.all([
      prisma.marketDeployment.groupBy({
        by: ['price'],
        where: {
          techNetworkId,
          side: 'BUY',
          ...buildUnexpiredOpenOrderWhere(now, coin),
        },
        _sum: { remainingQty: true, remainingQtyE8: true },
        _count: { id: true },
        orderBy: { price: 'desc' },
        take: 20,
      }),
      prisma.marketDeployment.groupBy({
        by: ['price'],
        where: {
          techNetworkId,
          side: 'SELL',
          ...buildUnexpiredOpenOrderWhere(now, coin),
        },
        _sum: { remainingQty: true, remainingQtyE8: true },
        _count: { id: true },
        orderBy: { price: 'asc' },
        take: 20,
      }),
    ]);

    const seviyeAdedi = (sum: { remainingQty: number | null; remainingQtyE8: bigint | null }) =>
      coin ? (sum.remainingQtyE8 ?? 0n) : (sum.remainingQty ?? 0);
    const toplam = (adetler: Array<number | bigint>): number | string =>
      coin
        ? tabandanCoinMetni(adetler.reduce<bigint>((t, a) => t + (a as bigint), 0n))
        : adetler.reduce<number>((t, a) => t + (a as number), 0);
    const goster = (a: number | bigint): number | string => (coin ? tabandanCoinMetni(a as bigint) : (a as number));

    const bidHam = bids.filter(b => b.price !== null).map(b => ({ price: b.price!, adet: seviyeAdedi(b._sum), n: b._count.id }));
    const askHam = asks.filter(a => a.price !== null).map(a => ({ price: a.price!, adet: seviyeAdedi(a._sum), n: a._count.id }));

    const bidEntries: OrderBookEntry[] = bidHam.map(b => ({
      price: b.price.toString(),
      quantity: goster(b.adet),
      orderCount: b.n,
    }));

    const askEntries: OrderBookEntry[] = askHam.map(a => ({
      price: a.price.toString(),
      quantity: goster(a.adet),
      orderCount: a.n,
    }));

    // Total available quantities
    const totalBuyQty = toplam(bidHam.map(b => b.adet));
    const totalSellQty = toplam(askHam.map(a => a.adet));

    return {
      techNetworkId,
      baseItemName: tradePair.baseItem.name,
      quoteAsset: tradePair.quoteAsset,
      lastPrice: tradePair.lastPrice?.toString() ?? null,
      volume24h: tradePair.volume24h.toString(),
      priceChange24h: tradePair.priceChange24h.toString(),
      high24h: tradePair.high24h?.toString() ?? null,
      low24h: tradePair.low24h?.toString() ?? null,
      // İKİZ [54]: bkz. `TradePairView.lastPriceStale` — aynı türetme.
      lastPriceStale: tradePair.lastPrice != null && tradePair.high24h == null,
      bestBid: bidEntries[0]?.price ?? null,
      bestAsk: askEntries[0]?.price ?? null,
      bids: bidEntries,
      asks: askEntries,
      availableForSale: totalSellQty,
      availableForBuy: totalBuyQty,
      coinSymbol: tradePair.baseItem.coinSymbol ?? null,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * Kullanıcının emirlerini listeler
 */
export async function listUserOrders(req: ListItemRequest, userId: string) {
  const { search, query, sort, cursor, limit } = req.query;

  try {
    logger.debug('marketOrder.list.start', { userId, cursor, limit, sort });

    const baseWhere = buildWhere({ search, query, searchFields: [] });
    const where: Prisma.MarketDeploymentWhereInput = {
      ...baseWhere,
      userId,
    };

    const orderByRaw = buildOrderBy(sort, MARKET_ORDER_SORT_CFG, MARKET_ORDER_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.MarketDeploymentWhereInput,
      Prisma.MarketDeploymentGetPayload<{
        include: { techNetwork: { include: { baseItem: true } } };
      }>,
      MarketOrderView
    >({
      prismaFindMany: args =>
        prisma.marketDeployment.findMany({
          ...(args as Prisma.MarketDeploymentFindManyArgs),
          include: { techNetwork: { include: { baseItem: true } } },
        }),
      sortCfg: MARKET_ORDER_SORT_CFG,
      cursorDefaults: MARKET_ORDER_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      // Satır oyuncunun DİLİNDE konuşur: uuid değil item adı.
      mapRow: o => ({
        ...mapOrderToView(o),
        baseItemName: o.techNetwork.baseItem.name,
        baseItemImageUrl: o.techNetwork.baseItem.imageUrl,
        baseItemCode: o.techNetwork.baseItem.itemCode,
      }),
    });

    logger.info('marketOrder.list.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

// Helper function
function mapOrderToView(order: MarketDeployment): MarketDeploymentView {
  return {
    id: order.id,
    userId: order.userId,
    // Ev mi oyuncu mu — TEK sabitten türetilir, ikinci liste YOK.
    sellerKind: order.userId === VENDOR_ID ? 'VENDOR' : 'PLAYER',
    techNetworkId: order.techNetworkId,
    side: order.side,
    type: order.type,
    status: order.status,
    price: order.price?.toString() ?? null,
    // KARAR 25 — coin emrinde METİN ("0.5"), genel emirde sayı (bayt bayt eski).
    quantity: gorunumAdedi(order.quantity, order.quantityE8),
    filledQuantity: gorunumAdedi(order.filledQuantity, order.filledQuantityE8),
    remainingQty: gorunumAdedi(order.remainingQty, order.remainingQtyE8),
    expiresAt: order.expiresAt,
    createdAt: order.createdAt,
    filledAt: order.filledAt,
    cancelledAt: order.cancelledAt,
  };
}

/**
 * 🔬 YALNIZ NÖBET İÇİN — `mapOrderToView` dosya-yereldir ve `sellerKind`
 * türetmesi onun içinde yaşar. Nöbetin kuralı YENİDEN KURMASI yerine
 * ÇAĞIRMASI için dışa açılıyor ([[feedback_nobet_sadakati]]: test kendi
 * kopyasını sınarsa servisi bozan mutasyon YEŞİL kalır — bugün bir kez oldu).
 * Üretim yolu bu adı KULLANMAZ.
 */
export const __test_mapOrderToView = mapOrderToView;
