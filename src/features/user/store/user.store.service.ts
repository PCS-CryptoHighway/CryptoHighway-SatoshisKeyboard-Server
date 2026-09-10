import { ListItemRequest } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { ensurePermission } from '../../../core/services/permission.service';
import { prismaProblems } from '../../../utils/problems';
import prisma, { Tx } from '../../../core/config/db';
import { StoreIncomingBidView, StoreUserBidView } from './user.store.types';
import {
  GameCurrency,
  MarketDeploymentStatus,
  NetworkQuoteAsset,
  NotificationTopic,
  Prisma,
  StoreItemBidStatus,
  StoreItemStatus, MemoryCoreTransactionType } from '@prisma/client';

/**
 * Defter emri durumu → eski teklif durumu. iOS `status` dizesini okuyor;
 * sözleşme korunur, kaynak değişir.
 *   OPEN/PARTIAL → PLACED (hâlâ açık; PARTIAL kısmen dolmuş ama yaşıyor)
 *   FILLED       → ACCEPTED (teklif karşılandı)
 *   CANCELLED    → CANCELLED
 */
/**
 * Eski TEKLİF sözlüğüyle gelen `status` filtresini DEFTER sözlüğüne çevirir.
 *
 * Depolama değişti diye API sözleşmesi değişmez: istemci hâlâ
 * `?query=status==PLACED` gönderebilir. Çeviri olmadan Prisma
 * *"Invalid value for argument `equals`. Expected MarketDeploymentStatus"*
 * atıyor ve uç **500** dönüyordu — depolama detayı kullanıcıya çöküş olarak
 * sızardı. (Bugün iOS yalnız `limit`+`cursor` gönderiyor, yani uygulamadan
 * erişilemez; yine de sözleşme korunur.)
 *
 * Defterde karşılığı OLMAYAN değerler (PENDING/REJECTED/SOLDOUT) hata değil
 * BOŞ SONUÇ üretir: o durum artık var olmayan bir dünyaya aittir.
 */
function ceviriTeklifDurumFiltresi(
  where: Prisma.MarketDeploymentWhereInput,
): Prisma.MarketDeploymentWhereInput {
  const gez = (w: Prisma.MarketDeploymentWhereInput): Prisma.MarketDeploymentWhereInput => {
    const kopya: Record<string, unknown> = { ...(w as Record<string, unknown>) };
    if (Array.isArray(kopya.AND)) {
      kopya.AND = (kopya.AND as Prisma.MarketDeploymentWhereInput[]).map(gez);
    }
    const ham = kopya.status as unknown;
    if (ham === undefined || ham === null) return kopya as Prisma.MarketDeploymentWhereInput;

    const deger =
      typeof ham === 'string'
        ? ham
        : typeof (ham as { equals?: unknown }).equals === 'string'
          ? ((ham as { equals: string }).equals)
          : undefined;
    if (deger === undefined) return kopya as Prisma.MarketDeploymentWhereInput;

    // Zaten defter sözlüğündeyse dokunma.
    if ((Object.values(MarketDeploymentStatus) as string[]).includes(deger)) {
      return kopya as Prisma.MarketDeploymentWhereInput;
    }
    if (deger === StoreItemBidStatus.PLACED) {
      kopya.status = { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] };
    } else if (deger === StoreItemBidStatus.ACCEPTED) {
      kopya.status = { equals: MarketDeploymentStatus.FILLED };
    } else if (deger === StoreItemBidStatus.CANCELLED) {
      kopya.status = { equals: MarketDeploymentStatus.CANCELLED };
    } else {
      // Karşılığı yok → hiçbir satır eşleşmesin (çökme değil, boş liste).
      kopya.status = { in: [] };
    }
    return kopya as Prisma.MarketDeploymentWhereInput;
  };
  return gez(where);
}

function bidStatusOfOrder(status: MarketDeploymentStatus): StoreItemBidStatus {
  if (status === MarketDeploymentStatus.FILLED) return StoreItemBidStatus.ACCEPTED;
  if (status === MarketDeploymentStatus.CANCELLED) return StoreItemBidStatus.CANCELLED;
  return StoreItemBidStatus.PLACED;
}

/**
 * TEKLİFİN PARA BİRİMİ ÇİFTTEN TÜRETİLİR — ETİKET KOŞULSUZDU (2026-09-09)
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 🔴 KUSUR: `listUserStoreBids` ve `cancelStoreItemBid` para birimini
 * `GameCurrency.GOLD` diye SABİT yazıyordu (4 satır, hiçbiri koşullu).
 * Oysa bir BUY emrinin neyi kilitlediğini ÇİFT söyler
 * (`market.deployment.service.ts` → createMarketDeployment):
 *
 *   quoteAsset = 'P1X'  → `reserveFunds(... pool:'TERMINAL')` — GERÇEK P1X
 *   quoteAsset = 'ITEM' → alıcının quote UserItem'ı rezerve edilir (GOLD)
 *
 * Yani P1X-kotalı bir çiftte oyuncunun P1X'i kilitleniyor, "Tekliflerim"
 * ekranı ise GOLD kilitlenmiş gibi gösteriyordu. Bu ekran teklifi İPTAL
 * ETME yeridir; neyin geri geleceğini yanlış söylemek bir para iddiasının
 * yanlış olmasıdır.
 *
 * ⚠ KAPSAM — ÖLÇÜLDÜ, ABARTILMIYOR: mağaza ilan yolu (`createStoreItem`)
 * çifti DAİMA `quoteAsset:'ITEM'` + quoteItem=GOLD kuruyor, yani mağaza
 * teklifleri için GOLD ZATEN DOĞRUYDU ve orada hiçbir şey değişmez.
 * Kusur, aynı listenin gösterdiği MARKETPLACE BUY emirlerinde ısırıyor:
 * P1X-kotalı çiftler gerçek (`src/seed/start.ts` → `tradepair-gold-usd`,
 * `tradepair-item1-usd`) ve `listUserStoreBids` `side:'BUY'` olan HER emri
 * listeler — çift ayrımı yapmaz.
 *
 * ⚠ ITEM → GOLD eşlemesinin sınırı DÜRÜSTÇE yazılıyor: `GameCurrency`
 * yalnız P1X|GOLD taşır. Sistemin ÜRETTİĞİ her ITEM-kotalı çiftin quote
 * item'ı GOLD'dur (`createStoreItem` otomatik çifti + `trade.pair.service`
 * → `backfillTradePairsForOwnedItems`, ikisi de `itemCode:'GOLD'` arar), bu
 * yüzden eşleme bugün TAMDIR. Yalnız yönetici ucundan elle açılan
 * GOLD-DIŞI quote item'lı bir çift bu enum'da temsil edilemez; o gün
 * çözüm etiketi düzeltmek değil `GameCurrency`yi genişletmektir.
 */
function bidCurrencyOfPair(quoteAsset: NetworkQuoteAsset): GameCurrency {
  return quoteAsset === 'P1X' ? GameCurrency.P1X : GameCurrency.GOLD;
}
import { buildOrderBy } from '../../../utils/deployment-by';
import { buildWhere } from '../../../utils/filter-parser';
import {
  BID_SORT_CFG,
  ITEM_SORT_CFG,
  ITEM_CURSOR_DEFAULTS,
  SALE_SORT_CFG,
  SALE_CURSOR_DEFAULTS,
} from './user.store.config';
import {
  BID_CURSOR_DEFAULTS,
  BID_ORDER_CURSOR_DEFAULTS,
  BID_ORDER_SORT_CFG,
} from './user.store.config';
import logger from '../../../core/config/logger';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { StoreSaleView } from '../../store/sale/store.sale.types';
import { soldoutUserItemReservation, transferUserItem } from '../item/user.item.service';
import { releaseFunds, transferOneToOneFunds } from '../../memoryCore/memoryCore.service';
import { emitPurchaseCompleted } from '../../store/item/store.item.event';
import { sendNotificationEvent } from '../../notification/notification.queue';
import { cancelMarketDeployment } from '../../marketplace/deployment/market.deployment.service';

/**
 * TEKLİFLERİM — ÖLÜ TABLODAN DEFTERE (2026-08-17)
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 🔴 CANLI KIRIK — ÖLÇÜLDÜ
 *
 * Bu fonksiyon `prisma.storeItemBid` okuyordu. O tablo split-brain fix'inden
 * beri HİÇ YAZILMIYOR: teklif artık `bidStoreItem` → `createMarketDeployment`
 * ile order-book'a BUY LIMIT emri olarak gidiyor. Prod ölçümü (2026-08-17):
 *
 *     StoreItemBid satır sayısı ......... 0   (hiç yazılmamış)
 *     MarketDeployment BUY emri ......... 91  (1'i hâlâ açık)
 *
 * Yani 91 gerçek teklif varken oyuncunun "tekliflerim" ekranı SIFIR
 * gösteriyordu. `tests/store/store.item.bid.test.ts` başlığı bunu
 * *"ÜRETİM BULGUSU"* diye kayda geçirmişti; kapatılmamıştı.
 *
 * Ve tek başına boş ekran değil, PARA TUZAĞI: teklif verilirken oyuncunun
 * P1X'i rezerve ediliyor. Teklif görünmediği için oyuncu onu bulamıyor,
 * `cancelStoreItemBid` de aynı ölü tabloyu yazdığı için İPTAL EDEMİYOR, ve
 * `bidStoreItem` emre `expiresAt` KOYMUYOR (91/91 emirde null) — yani süresi
 * de dolmuyor. Ölçülen gerçek kayıp bugün küçük (1 açık emir, 10 P1X, 4
 * gündür kilitli) ama mekanizma trafikle büyür.
 *
 * ⚠ KAPSAM SINIRI (bilinçli): burada YALNIZ GİDEN teklif (kendi BUY
 * emirlerim) ve iptali defter modeline taşındı. GELEN teklif ucu
 * (`listUserStoreItemBids` + accept/reject) DOKUNULMADI — order-book'ta
 * "gelen teklifi kabul et" diye bir kavram yok (eşleşme otomatiktir) ve
 * teklif akışının hangi model olacağı bir ÜRÜN KARARIDIR; karar verilmeden
 * yazılacak her assertion yanlış davranışı çivilerdi.
 */
export const listUserStoreBids = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('bid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { query, sort, cursor, limit } = req.query;
    logger.debug('bid.list.start.orderbook', { query, sort, cursor, limit });

    const where: Prisma.MarketDeploymentWhereInput = ceviriTeklifDurumFiltresi({
      AND: [{ userId, side: 'BUY' }, buildWhere({ query }) as Prisma.MarketDeploymentWhereInput],
    });
    const orderBy = buildOrderBy(sort, BID_ORDER_SORT_CFG, BID_ORDER_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.MarketDeploymentWhereInput,
      Prisma.MarketDeploymentGetPayload<{
        include: { techNetwork: { include: { baseItem: true } } };
      }>,
      StoreUserBidView
    >({
      prismaFindMany: args =>
        prisma.marketDeployment.findMany({
          ...(args as Prisma.MarketDeploymentFindManyArgs),
          include: { techNetwork: { include: { baseItem: true } } },
        }),
      sortCfg: BID_ORDER_SORT_CFG,
      cursorDefaults: BID_ORDER_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: order => ({
        // Defterde teklif = emrin kendisi; iptal de bu id ile yapılır.
        id: order.id,
        // ⚠ Emir bir İLANA değil bir ÇİFTE (techNetwork) yerleşir — hedef
        // ilanın id'si defterde SAKLANMIYOR. Alan iOS'ta yalnız decode
        // ediliyor (View/ViewModel'de tek kullanım yok, grep'lendi), o yüzden
        // emrin kendi id'si verilir; uydurma bir ilan id'si üretilmez.
        storeItemId: order.id,
        storeItemName: order.techNetwork.baseItem.name,
        storeItemDescription: order.techNetwork.baseItem.description,
        storeItemImageUrl: order.techNetwork.baseItem.imageUrl,
        storeItemPrice: (order.price ?? new Prisma.Decimal(0)).toString(),
        storeItemCurrency: bidCurrencyOfPair(order.techNetwork.quoteAsset),
        storeItemQuantity: order.quantity,
        bid: (order.price ?? new Prisma.Decimal(0)).toString(),
        currency: bidCurrencyOfPair(order.techNetwork.quoteAsset),
        createdAt: order.createdAt,
        status: bidStatusOfOrder(order.status),
        note: undefined,
      }),
    });

    logger.info('bid.list.success.orderbook', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Bid');
  }
};

export const listUserStoreItems = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { query, sort, cursor, limit } = req.query;
    logger.debug('item.list.start', {
      query,
      sort,
      cursor,
      limit,
    });
    const where: Prisma.StoreItemWhereInput = {
      AND: [{ sellerId: userId }, { status: 'ACTIVE', ...buildWhere({ query }) }],
    };
    const orderBy = buildOrderBy(sort, ITEM_SORT_CFG, ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.storeItem.findMany,
      sortCfg: ITEM_SORT_CFG,
      cursorDefaults: ITEM_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('item.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Items');
  }
};

export const listUserStoreItemBids = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItemBid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { query, sort, cursor, limit } = req.query;
    logger.debug('item.bid.list.start', {
      query,
      sort,
      cursor,
      limit,
    });
    const orderBy = buildOrderBy(sort, BID_SORT_CFG, BID_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.StoreItemBidWhereInput,
      Prisma.StoreItemBidGetPayload<{ include: { storeItem: true; bidder: true } }>,
      StoreIncomingBidView
    >({
      prismaFindMany: args =>
        prisma.storeItemBid.findMany({
          ...(args as Prisma.StoreItemBidFindManyArgs),
          include: { storeItem: true, bidder: true },
        }),
      sortCfg: BID_SORT_CFG,
      cursorDefaults: BID_CURSOR_DEFAULTS,
      where: { AND: [{ storeItem: { sellerId: userId } }, buildWhere({ query })] },
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: bid => ({
        id: bid.id,
        storeItemId: bid.storeItem.id,
        storeItemQuantity: bid.storeItem.quantity,
        bidderId: bid.bidderId,
        bidderUsername: bid.bidder.username,
        bidderAvatarUrl: bid.bidder.avatarUrl ?? '',
        storeItemName: bid.storeItem.name,
        storeItemDescription: bid.storeItem.description,
        storeItemImageUrl: bid.storeItem.imageUrl,
        storeItemPrice: bid.storeItem.price.toString(),
        storeItemCurrency: bid.storeItem.currency,
        bid: bid.bid.toString(),
        currency: bid.currency,
        createdAt: bid.createdAt,
        status: bid.status,
        note: bid.note ?? undefined,
      }),
    });
    logger.info('item.bid.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Item Bids');
  }
};

export const getStoreItemBid = async (db: Tx = prisma, storeItemBidId: string) => {
  try {
    const bid = await db.storeItemBid.findUnique({
      where: { id: storeItemBidId },
      include: { storeItem: true, bidder: true },
    });
    if (!bid) {
      throw new HttpError(404, 'Store item bid not found', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    ensurePermission('storeItemBid/OWN_READ', {
      allowRoles: ['USER'],
      ownerId: bid.storeItem.sellerId,
    });
    const bidView: StoreIncomingBidView = {
      id: bid.id,
      storeItemId: bid.storeItem.id,
      storeItemQuantity: bid.storeItem.quantity,
      bidderId: bid.bidderId,
      bidderUsername: bid.bidder.username,
      bidderAvatarUrl: bid.bidder.avatarUrl ?? '',
      storeItemName: bid.storeItem.name,
      storeItemDescription: bid.storeItem.description,
      storeItemImageUrl: bid.storeItem.imageUrl,
      storeItemPrice: bid.storeItem.price.toString(),
      storeItemCurrency: bid.storeItem.currency,
      bid: bid.bid.toString(),
      currency: bid.currency,
      createdAt: bid.createdAt,
      status: bid.status,
      note: bid.note ?? undefined,
    };
    return bidView;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

export const listUserStoreSales = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { sort, cursor, limit, query } = req.query;
    logger.debug('sale.list.start', {
      sort,
      cursor,
      limit,
      query,
    });
    const where: Prisma.StoreSaleWhereInput = {
      AND: [{ sellerId: userId }, buildWhere({ query })],
    };
    const orderBy = buildOrderBy(sort, SALE_SORT_CFG, SALE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.StoreSaleWhereInput,
      Prisma.StoreSaleGetPayload<{ include: { storeItem: true } }>,
      StoreSaleView
    >({
      prismaFindMany: args =>
        prisma.storeSale.findMany({
          ...(args as Prisma.StoreSaleFindManyArgs),
          include: { storeItem: true },
        }),
      sortCfg: SALE_SORT_CFG,
      cursorDefaults: SALE_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: sale => ({
        id: sale.id,
        sellerId: sale.sellerId!,
        buyerId: sale.buyerId!,
        storeItemId: sale.storeItemId,
        storeItemName: sale.storeItem.name,
        storeItemDescription: sale.storeItem.description,
        storeItemImageUrl: sale.storeItem.imageUrl,
        storeItemPrice: sale.storeItem.price.toString(),
        storeItemQuantity: sale.storeItem.quantity,
        storeItemSoldPrice: sale.storeItem.soldPrice?.toString(),
        storeItemCurrency: sale.storeItem.currency,
        createdAt: sale.createdAt,
      }),
    });
    logger.info('sale.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Sales');
  }
};

export const listUserStorePurchases = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { sort, cursor, limit, query } = req.query;
    logger.debug('purchase.list.start', {
      sort,
      cursor,
      limit,
      query,
    });
    const where: Prisma.StoreSaleWhereInput = {
      AND: [{ buyerId: userId }, buildWhere({ query })],
    };
    const orderBy = buildOrderBy(sort, SALE_SORT_CFG, SALE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.StoreSaleWhereInput,
      Prisma.StoreSaleGetPayload<{ include: { storeItem: true } }>,
      StoreSaleView
    >({
      prismaFindMany: args =>
        prisma.storeSale.findMany({
          ...(args as Prisma.StoreSaleFindManyArgs),
          include: { storeItem: true },
        }),
      sortCfg: SALE_SORT_CFG,
      cursorDefaults: SALE_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: sale => ({
        id: sale.id,
        sellerId: sale.sellerId!,
        buyerId: sale.buyerId!,
        storeItemId: sale.storeItemId,
        storeItemName: sale.storeItem.name,
        storeItemDescription: sale.storeItem.description,
        storeItemImageUrl: sale.storeItem.imageUrl,
        storeItemPrice: sale.storeItem.price.toString(),
        storeItemQuantity: sale.storeItem.quantity,
        storeItemSoldPrice: sale.storeItem.soldPrice?.toString(),
        storeItemCurrency: sale.storeItem.currency,
        createdAt: sale.createdAt,
      }),
    });
    logger.info('purchase.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Purchases');
  }
};

export const acceptStoreItemBid = async (storeItemBidId: string): Promise<StoreIncomingBidView> => {
  try {
    const result = await prisma.$transaction(async tx => {
      const bid = await tx.storeItemBid.updateManyAndReturn({
        where: { id: storeItemBidId, status: 'PLACED' },
        data: { status: 'ACCEPTED' },
        include: { storeItem: true, bidder: true },
      });
      if (bid.length !== 1) throw new HttpError(409, 'Bid is not PLACED');
      const updatedBid = bid[0];
      const data = await tx.storeItem.updateManyAndReturn({
        where: { id: updatedBid.storeItem.id, status: StoreItemStatus.ACTIVE },
        data: { status: StoreItemStatus.SOLD, soldAt: new Date(), soldPrice: updatedBid.bid },
        select: {
          id: true,
          sellerId: true,
          userItemId: true,
          itemId: true,
          quantity: true,
          price: true,
          currency: true,
        },
      });
      if (data.length !== 1) throw new HttpError(409, 'Item is no longer available');
      ensurePermission('storeItem/OWN_ACCEPT_BID', {
        allowRoles: ['USER'],
        ownerId: updatedBid.storeItem.sellerId,
      });
      const updatedStoreItem = data[0];
      await soldoutUserItemReservation(tx, updatedStoreItem.id);
      await transferUserItem(tx, {
        fromUserItemId: updatedStoreItem.userItemId,
        toUserId: updatedBid.bidderId,
        itemId: updatedStoreItem.itemId,
        quantity: updatedStoreItem.quantity,
      });
      await transferOneToOneFunds(
        tx,
        {
          fromUserId: updatedBid.bidderId,
          toUserId: updatedStoreItem.sellerId,
          amount: updatedBid.bid,
          source: 'RESERVED',
        },
        {
          from: {
            type: MemoryCoreTransactionType.TRANSFER_OUT,
            referenceType: 'STORE_BID_ACCEPTED',
            referenceId: updatedBid.id,
            description: 'Bid accepted — bidder pays from RESERVED',
          },
          to: {
            type: MemoryCoreTransactionType.TRANSFER_IN,
            referenceType: 'STORE_BID_ACCEPTED',
            referenceId: updatedBid.id,
            description: 'Bid accepted — seller receives payment',
          },
        },
      );
      return {
        data: {
          id: updatedBid.id,
          storeItemId: updatedBid.storeItem.id,
          storeItemQuantity: updatedBid.storeItem.quantity,
          bidderId: updatedBid.bidderId,
          bidderUsername: updatedBid.bidder.username,
          bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
          storeItemName: updatedBid.storeItem.name,
          storeItemDescription: updatedBid.storeItem.description,
          storeItemImageUrl: updatedBid.storeItem.imageUrl,
          storeItemPrice: updatedBid.storeItem.price.toString(),
          storeItemCurrency: updatedBid.storeItem.currency,
          bid: updatedBid.bid.toString(),
          currency: updatedBid.currency,
          createdAt: updatedBid.createdAt,
          status: updatedBid.status,
          note: updatedBid.note ?? undefined,
        },
        sellerId: updatedStoreItem.sellerId,
      };
    });
    logger.info('storeItem.bid.accept.success', { storeItemBidId });
    emitPurchaseCompleted({
      storeItemId: result.data.storeItemId,
      buyerId: result.data.bidderId,
      sellerId: result.sellerId,
    });
    void sendNotificationEvent({
      userId: result.data.bidderId, // Alıcı: Teklifi Yapan
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'store_bid_accepted',
      data: {
        name: result.data.storeItemName,
        price: result.data.bid,
        currency: result.data.currency,
        imageUrl: result.data.storeItemImageUrl,
        path: 'my-bid',
      },
    });
    return result.data;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

export const rejectStoreItemBid = async (storeItemBidId: string): Promise<StoreIncomingBidView> => {
  try {
    const result = await prisma.$transaction(async tx => {
      const bid = await tx.storeItemBid.updateManyAndReturn({
        where: { id: storeItemBidId, status: 'PLACED' },
        data: { status: 'REJECTED' },
        include: { storeItem: true, bidder: true },
      });
      if (bid.length !== 1) throw new HttpError(409, 'Bid is not PLACED');
      const updatedBid = bid[0];
      ensurePermission('storeItem/OWN_REJECT_BID', {
        allowRoles: ['USER'],
        ownerId: updatedBid.storeItem.sellerId,
      });
      await releaseFunds(
        tx,
        {
          userId: updatedBid.bidderId,
          amount: updatedBid.bid,
        },
        {
          type: MemoryCoreTransactionType.RELEASE,
          referenceType: 'STORE_BID_REJECTED',
          referenceId: updatedBid.id,
          description: 'Bid rejected by seller — reservation released to bidder',
        },
      );
      return {
        id: updatedBid.id,
        storeItemId: updatedBid.storeItem.id,
        storeItemQuantity: updatedBid.storeItem.quantity,
        bidderId: updatedBid.bidderId,
        bidderUsername: updatedBid.bidder.username,
        bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
        storeItemName: updatedBid.storeItem.name,
        storeItemDescription: updatedBid.storeItem.description,
        storeItemImageUrl: updatedBid.storeItem.imageUrl,
        storeItemPrice: updatedBid.storeItem.price.toString(),
        storeItemCurrency: updatedBid.storeItem.currency,
        bid: updatedBid.bid.toString(),
        currency: updatedBid.currency,
        createdAt: updatedBid.createdAt,
        status: updatedBid.status,
        note: updatedBid.note ?? undefined,
      };
    });
    void sendNotificationEvent({
      userId: result.bidderId,
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'store_bid_rejected',
      data: {
        name: result.storeItemName,
        price: result.bid,
        currency: result.currency,
        imageUrl: result.storeItemImageUrl,
        path: 'my-bid',
      },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

export const pendingStoreItemBid = async (
  storeItemBidId: string,
): Promise<StoreIncomingBidView> => {
  try {
    const result = await prisma.$transaction(async tx => {
      const bid = await tx.storeItemBid.updateManyAndReturn({
        where: { id: storeItemBidId, status: 'PLACED' },
        data: { status: 'PENDING' },
        include: { storeItem: true, bidder: true },
      });
      if (bid.length !== 1) throw new HttpError(409, 'Bid is not PLACED');
      const updatedBid = bid[0];
      ensurePermission('storeItem/OWN_PENDING_BID', {
        allowRoles: ['USER'],
        ownerId: updatedBid.storeItem.sellerId,
      });
      return {
        id: updatedBid.id,
        storeItemId: updatedBid.storeItem.id,
        storeItemQuantity: updatedBid.storeItem.quantity,
        bidderId: updatedBid.bidderId,
        bidderUsername: updatedBid.bidder.username,
        bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
        storeItemName: updatedBid.storeItem.name,
        storeItemDescription: updatedBid.storeItem.description,
        storeItemImageUrl: updatedBid.storeItem.imageUrl,
        storeItemPrice: updatedBid.storeItem.price.toString(),
        storeItemCurrency: updatedBid.storeItem.currency,
        bid: updatedBid.bid.toString(),
        currency: updatedBid.currency,
        createdAt: updatedBid.createdAt,
        status: updatedBid.status,
        note: updatedBid.note ?? undefined,
      };
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

/**
 * TEKLİFİ İPTAL ET — ÖLÜ TABLODAN DEFTERE (2026-08-17)
 *
 * Eski gövde `storeItemBid` satırını CANCELLED yapıp `releaseFunds` çağırıyordu.
 * O tablo HİÇ YAZILMIYOR (prod: 0 satır), yani bu uç HER ZAMAN 409 dönüyordu:
 * **oyuncu verdiği teklifi iptal EDEMİYORDU.** Teklif verirken P1X rezerve
 * edildiği, teklif "tekliflerim" listesinde görünmediği (aynı ölü tablo) ve
 * emirlere `expiresAt` konmadığı (prod: 91/91 null) için para süresiz
 * kilitleniyordu.
 *
 * Artık iptal defterin kendi yoluna devredilir: `cancelMarketDeployment`
 * sahiplik kontrolünü, durum kontrolünü ve rezervin İADESİNİ zaten yapıyor —
 * burada ikinci bir `releaseFunds` ÇAĞRILMAZ (çift iade olurdu).
 */
export const cancelStoreItemBid = async (
  storeItemBidId: string,
  userId: string,
): Promise<StoreUserBidView> => {
  try {
    const order = await prisma.marketDeployment.findUnique({
      where: { id: storeItemBidId },
      include: { techNetwork: { include: { baseItem: true } } },
    });
    if (!order || order.side !== 'BUY') throw new HttpError(404, 'Bid not found');

    ensurePermission('storeItem/OWN_CANCEL_BID', {
      allowRoles: ['USER'],
      ownerId: order.userId,
    });
    if (order.userId !== userId) throw new HttpError(403, 'Permission denied');

    // Rezerv iadesi ve durum geçişi BURADA DEĞİL, defterde yapılır.
    await cancelMarketDeployment({ orderId: order.id, userId });

    return {
      id: order.id,
      storeItemId: order.id,
      storeItemName: order.techNetwork.baseItem.name,
      storeItemDescription: order.techNetwork.baseItem.description,
      storeItemImageUrl: order.techNetwork.baseItem.imageUrl,
      storeItemPrice: (order.price ?? new Prisma.Decimal(0)).toString(),
      storeItemCurrency: bidCurrencyOfPair(order.techNetwork.quoteAsset),
      storeItemQuantity: order.quantity,
      bid: (order.price ?? new Prisma.Decimal(0)).toString(),
      currency: bidCurrencyOfPair(order.techNetwork.quoteAsset),
      createdAt: order.createdAt,
      status: StoreItemBidStatus.CANCELLED,
      note: undefined,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};
