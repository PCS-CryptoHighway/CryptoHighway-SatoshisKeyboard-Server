// FIX (audit MEDIUM): marketplace convergence sonrası ölü kalan import'lar temizlendi
// (NotificationTopic, StoreItemBidStatus, buildOrderBy/buildWhere, reserveFunds/
// transferOneToOneFunds, StoreIncomingBidView, user-item reservation/transfer, getUserItemById).
import { GameCurrency, Prisma, StoreItemStatus } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ensurePermission } from '../../../core/services/permission.service';
import { rulesService } from '../../../core/services/rules.service';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { StoreItemBidCtx, StoreItemCancelCtx, StoreItemCreateCtx } from './store.item.rule';
import { bidStoreItemCommandSchema, createStoreItemCommandSchema } from './store.item.schema';
import { ListItemRequest } from '../../../core/types/schema';
import {
  createMarketDeployment,
  cancelMarketDeployment,
  marketBuy,
  getMarketQuote,
} from '../../marketplace/deployment/market.deployment.service';
import { MarketDeploymentStatus, TechNetworkStatus } from '@prisma/client';
import { STORE_ITEM_CURSOR_DEFAULTS, STORE_ITEM_SORT_CFG } from './store.item.config';
import { emitPurchaseCompleted } from './store.item.event';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { sendNotificationEvent } from '../../notification/notification.queue';
import { hydrateRows } from '../../../core/i18n/content-hydrate';

export const createStoreItem = async (command: unknown) => {
  try {
    const data = createStoreItemCommandSchema.parse(command);
    logger.debug('storeItem.create.start.proxy', data);
    
    const userItem = await prisma.userItem.findUnique({ where: { id: data.userItemId }, include: { item: true } });
    if (!userItem) throw new HttpError(404, 'UserItem not found');
    if (userItem.userId !== data.sellerId) throw new HttpError(403, 'Permission denied');
    
    // Apple Compliance & Logic: GOLD cannot be sold for GOLD.
    if (userItem.item?.itemCode === 'GOLD') {
      throw new HttpError(400, 'GOLD cannot be listed on the market');
    }
    
    ensurePermission('storeItem/OWN_CREATE', { allowRoles: ['USER'], ownerId: userItem.userId });
    
    let tradePair = await prisma.techNetwork.findFirst({
      where: { baseItemId: userItem.itemId, quoteAsset: 'ITEM' }
    });
    
    // Auto-create pair if it doesn't exist
    if (!tradePair) {
      const goldItem = await prisma.item.findFirst({ where: { itemCode: 'GOLD' } });
      if (!goldItem) throw new HttpError(500, 'GOLD item not found in database');
      
      tradePair = await prisma.techNetwork.create({
        data: {
          baseItemId: userItem.itemId,
          quoteAsset: 'ITEM',
          quoteItemId: goldItem.id,
          status: TechNetworkStatus.ACTIVE,
          minQuantity: 1,
          pricePrecision: 2,
          volume24h: 0,
          priceChange24h: 0
        }
      });
      logger.info('storeItem.auto_pair.created', { tradePairId: tradePair.id });
    }
    
    const result = await createMarketDeployment({
      userId: data.sellerId,
      techNetworkId: tradePair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: data.price,
      quantity: data.quantity,
      reservedItemId: data.userItemId
    });
    
    logger.info('storeItem.create.success.proxy', { orderId: result.data.id });
    return { data: { id: result.data.id } };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItemProxy');
  }
};

export const getStoreItem = async (id: string, locale?: string) => {
  try {
    ensurePermission('storeItem/READ', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });

    // Split-brain fix (#6/#7): create/list/delete zaten MarketDeployment kullanıyor;
    // get de MarketDeployment'tan okur (eski StoreItem tablosu artık yazılmıyor).
    const d = await prisma.marketDeployment.findUnique({
      where: { id },
      include: { user: true, techNetwork: { include: { baseItem: true } } },
    });
    if (!d || d.side !== 'SELL') throw new HttpError(404, 'StoreItem not found');

    const isActive =
      (d.status === MarketDeploymentStatus.OPEN || d.status === MarketDeploymentStatus.PARTIAL) &&
      d.remainingQty > 0;

    if (!isActive) {
      let permitted = false;
      try {
        ensurePermission('storeItem/OWN_READ_NON_ACTIVE', {
          ownerId: d.userId,
          allowRoles: ['USER'],
        });
        permitted = true;
      } catch {
        // ignore: yetkin yoksa permitted=false kalır
      }
      if (!permitted) throw new HttpError(404, 'StoreItem not found');
    }

    // StoreItem-uyumlu shape (eski caller'lar + bidStoreItem için)
    const view = {
      id: d.id,
      userItemId: d.reservedItemId ?? '',
      sellerId: d.userId,
      itemId: d.techNetwork.baseItemId,
      techNetworkId: d.techNetworkId,
      currency: GameCurrency.GOLD,
      price: d.price ?? new Prisma.Decimal(0),
      quantity: d.remainingQty,
      status: isActive ? StoreItemStatus.ACTIVE : StoreItemStatus.SOLD,
      createdAt: d.createdAt,
      item: {
        name: d.techNetwork.baseItem.name,
        imageUrl: d.techNetwork.baseItem.imageUrl,
        description: d.techNetwork.baseItem.description,
      },
      seller: { id: d.user.id, username: d.user.username, avatarUrl: d.user.avatarUrl },
    };

    // S-06 dalga-2 — vitrin ilanı da envanterle aynı dili konuşur
    // (yalnız description; ad [K] tek dilde).
    await hydrateRows('ITEM', locale, [view],
      v => v.itemId,
      (v, tr) => { if (tr.description) v.item.description = tr.description; });

    return view;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const deleteStoreItem = async (id: string): Promise<void> => {
  try {
    logger.debug('storeItem.delete.start.proxy', { id });
    const deployment = await prisma.marketDeployment.findUnique({ where: { id } });
    if (!deployment) throw new HttpError(404, 'Listing not found');
    
    ensurePermission('storeItem/OWN_DELETE', {
      allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'],
      ownerId: deployment.userId,
    });
    
    await cancelMarketDeployment({ orderId: id, userId: deployment.userId });
    logger.info('storeItem.delete.success.proxy', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItemProxy');
  }
};

/**
 * Market-Buy: kullanıcı specific bir order'a tıklamadan, sadece itemCode + quantity verir.
 * Sistem en ucuz active StoreItem'lardan başlayarak (price ASC, createdAt ASC FIFO) sırayla
 * fill eder. Buyer'ın gold'u yetmezse veya yeterli aktif order kalmadıysa partial=true döner.
 *
 * UX prensibi (§28): yeni kullanıcı specific order seçemez — sadece "X adet al" ile market'e girer,
 * en ucuzunu otomatik alır. Bu sayede satmayı öğrenen kullanıcı fiyatlama ile rekabet eder.
 *
 * @param buyerId Alıcı user ID
 * @param itemCode Hedef item code (örn. "REFINEMENT_BOOST_SCROLL", "ITM_001")
 * @param level Equipment için seviye (default 0 — Standard / consumables için)
 * @param requestedQuantity İstenen toplam adet
 */
export interface MarketBuyResult {
  filledQuantity: number;
  totalGoldSpent: string;       // Decimal string (BigNumber-safe)
  orderCount: number;
  avgPrice: string;             // Decimal string
  partial: boolean;
}

export const marketBuyItem = async (
  buyerId: string,
  itemCode: string,
  level: number,
  requestedQuantity: number,
): Promise<MarketBuyResult> => {
  try {
    if (requestedQuantity <= 0) {
      throw new HttpError(400, 'Quantity must be > 0');
    }
    ensurePermission('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });
    logger.debug('storeItem.marketBuy.start.proxy', { buyerId, itemCode, level, requestedQuantity });

    const EMPTY: MarketBuyResult = {
      filledQuantity: 0,
      totalGoldSpent: '0',
      orderCount: 0,
      avgPrice: '0',
      partial: true,
    };

    // Split-brain fix (#6): eski StoreItem tablosu yerine marketplace order-book'a delege.
    // Marketplace yalnızca level 0 item trade eder.
    if (level !== 0) return EMPTY;

    const item = await prisma.item.findUnique({
      where: { itemCode },
      select: { id: true, status: true },
    });
    if (!item || item.status !== 'ACTIVE') {
      throw new HttpError(404, `Item '${itemCode}' not found or inactive`);
    }
    const tradePair = await prisma.techNetwork.findFirst({
      where: { baseItemId: item.id, quoteAsset: 'ITEM', status: TechNetworkStatus.ACTIVE },
      select: { id: true },
    });
    if (!tradePair) return EMPTY;

    // Anlık tahmin (quote) — eski sync UX için yaklaşık sonuç. Gerçek dolum async
    // worker'da settle olur (marketplace_order_filled bildirimi gönderilir).
    const quote = await getMarketQuote(tradePair.id, 'BUY', requestedQuantity);
    // MARKET BUY order'ı yerleştir (queue → worker fill).
    await marketBuy({ userId: buyerId, techNetworkId: tradePair.id, quantity: requestedQuantity });

    const filled = Math.min(quote.availableQuantity, requestedQuantity);
    const result: MarketBuyResult = {
      filledQuantity: filled,
      totalGoldSpent: quote.estimatedTotal,
      orderCount: quote.fills.length,
      avgPrice: filled > 0 ? quote.estimatedPrice : '0',
      partial: filled < requestedQuantity,
    };
    logger.info('storeItem.marketBuy.success.proxy', { buyerId, itemCode, ...result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const purchaseStoreItem = async (storeItemId: string, buyerId: string) => {
  try {
    logger.debug('storeItem.purchase.start.proxy', { storeItemId, buyerId });
    ensurePermission('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });

    // Split-brain fix (#6): storeItemId artık bir MarketDeployment (SELL listing) id'si
    // (create/list MarketDeployment kullanıyor). Order-book'a o item için MARKET BUY
    // yerleştir; item/gold transfer + bildirim async worker'da settle olur.
    const listing = await prisma.marketDeployment.findUnique({
      where: { id: storeItemId },
      select: {
        side: true,
        status: true,
        techNetworkId: true,
        remainingQty: true,
        userId: true,
      },
    });
    if (!listing || listing.side !== 'SELL') throw new HttpError(404, 'Item not found');
    if (listing.userId === buyerId) throw new HttpError(400, 'Seller cannot purchase own item');

    // ÖLÜ İLANA SATIŞ (2026-08-11 — tests/store/store.buy.test.ts başlığında
    // "ÜRETİM BULGUSU, düzeltilmedi" diye kayda geçmişti; şimdi kapatıldı).
    //
    // Kapı yalnız `side !== 'SELL'` bakıyordu. İlan CANCELLED ya da FILLED olsa
    // bile uç 204 dönüyor ve `marketBuy` alıcının GOLD'unu REZERVE ediyordu.
    // Üstelik `Math.max(1, ...)` yüzünden `remainingQty = 0` olan bir ilanda
    // bile 1 adetlik emir yerleşiyordu — yani satılacak hiçbir şey yokken
    // oyuncunun parası kilitleniyordu. "Para alındı, ürün yok" sınıfı.
    //
    // Artık: yalnız GERÇEKTEN alınabilir ilan (OPEN/PARTIAL + kalan miktar > 0)
    // emir yerleştirir. Ölü ilan 404 — kaybolmuş ilanla iptal edilmiş ilan
    // alıcı için aynı şeydir: burada satılık bir şey yok.
    const purchasable =
      (listing.status === 'OPEN' || listing.status === 'PARTIAL') && listing.remainingQty > 0;
    if (!purchasable) {
      logger.info('storeItem.purchase.deadListing', {
        storeItemId,
        buyerId,
        status: listing.status,
        remainingQty: listing.remainingQty,
      });
      throw new HttpError(404, 'Item not found');
    }

    const qty = Math.floor(listing.remainingQty);
    await marketBuy({ userId: buyerId, techNetworkId: listing.techNetworkId, quantity: qty });

    logger.info('storeItem.purchase.success.proxy', { storeItemId, buyerId, qty });
    return;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const listStoreItem = async (req: ListItemRequest, locale?: string) => {
  // 2026-07-16 — sort (asc|desc, fiyat) ve gameId parametreleri proxy
  // yeniden-yazımında (split-brain fix) sessizce düşmüştü: iOS'un fiyat
  // sıralama okları ve oyun sekmeleri çalışmıyordu.
  const { search, sort } = req.query;
  const gameId = (req.query as { gameId?: string }).gameId;
  try {
    logger.debug('storeItem.list.start.proxy', { search, sort });
    ensurePermission('storeItem/QUERY', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });
    
    // Aggregated vitrin: katalog küçük (≤100 item) ve proxy cursor
    // pagination desteklemiyor (cursor:null) — istemcinin limit=10'u
    // listeyi sessizce 10 item'a kırpıyordu ("neden full liste gelmiyor").
    // Tam set döner; 100 güvenlik tavanı.
    const take = 100;

    // 2026-07-16 — Vitrin AGGREGATE: aynı item'ın kademeli emirleri (örn.
    // vendor 3 fiyat seviyesi) ayrı satırlar olarak listeyi dolduruyordu.
    // Item başına TEK satır: en iyi (en ucuz) ask + toplam adet. id = en ucuz
    // emrin id'si (bid/detail eski akışları çalışmaya devam eder). PARTIAL
    // dahil (remainingQty>0 olan kısmi dolmuş emir hâlâ satılıktır). Fiyat
    // sıralı çekildiği için grupta ilk görülen emir = en ucuz olan.
    // 🔴 ARAMA SIRASI DÜZELTİLDİ (2026-08-16) — bu bir DOĞRULUK hatasıydı.
    //
    // Eskiden `search` filtresi `slice(0, take)`ten SONRA uygulanıyordu:
    // arama, sayfaya GİREBİLENLERİN içinde arıyordu. Aranan eşya listede
    // olsa bile `take` sınırının altında kaldıysa oyuncu SIFIR sonuç
    // görüyordu — hatasız, sessiz, teşhis edilemez.
    //
    // Bugün ısırmıyor (prod: 33 farklı item < take 100) ama 100'ü aştığı
    // AN devreye girer ve arıza görünmezdir. [[feedback-no-defer]].
    //
    // Filtre artık DB'de: hem doğru (tüm katalogda arar) hem UCUZ (eşleşmeyen
    // satır hiç çekilmez). Karşılaştırma `insensitive` — eski JS filtresi
    // iki tarafı da `toLowerCase()` yapıyordu, davranış birebir korunur.
    const aramaTerimi = search ? String(search).trim() : '';
    const deployments = await prisma.marketDeployment.findMany({
      where: {
        side: 'SELL',
        status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
        remainingQty: { gt: 0 },
        ...(aramaTerimi
          ? {
              techNetwork: {
                baseItem: { name: { contains: aramaTerimi, mode: 'insensitive' as const } },
              },
            }
          : {}),
      },
      include: {
        user: true,
        techNetwork: { include: { baseItem: true } }
      },
      orderBy: [{ price: 'asc' }, { createdAt: 'asc' }]
    });

    const gameFiltered = gameId
      ? deployments.filter(d => d.techNetwork.baseItem.gameId === String(gameId))
      : deployments;

    const byItem = new Map<string, (typeof deployments)[number] & { totalQty: number }>();
    for (const d of gameFiltered) {
      const key = d.techNetwork.baseItemId;
      const existing = byItem.get(key);
      if (existing) {
        existing.totalQty += d.remainingQty;
      } else {
        byItem.set(key, Object.assign(d, { totalQty: d.remainingQty }));
      }
    }

    // Fiyat sıralaması: asc default (en ucuz önce — vitrin standardı);
    // desc = en pahalı önce. iOS 'price:desc' formatında gönderir (çekirdek
    // şema mirası), curl/yeni istemciler düz 'desc' — İKİSİ DE kabul.
    const sortDir = String(sort ?? '').toLowerCase().endsWith('desc') ? 'desc' : 'asc';
    const aggregated = Array.from(byItem.values());
    if (sortDir === 'desc') {
      aggregated.sort((x, y) => Number(y.price ?? 0) - Number(x.price ?? 0));
    }

    const mappedData = aggregated.slice(0, take).map(d => ({
      id: d.id,
      userItemId: d.reservedItemId ?? '',
      sellerId: d.userId,
      currency: 'GOLD',
      price: d.price ?? new Prisma.Decimal(0),
      quantity: d.totalQty,
      itemId: d.techNetwork.baseItemId,
      // iOS ItemIcon yerel pixel-art eşlemesi için (placeholder URL'lere
      // düşmemek adına) itemCode da döner.
      itemCode: d.techNetwork.baseItem.itemCode,
      name: d.techNetwork.baseItem.name,
      description: d.techNetwork.baseItem.description,
      imageUrl: d.techNetwork.baseItem.imageUrl,
      createdAt: d.createdAt,
      status: 'ACTIVE',
      seller: {
        id: d.user.id,
        username: d.user.username,
        avatarUrl: d.user.avatarUrl
      }
    }));
    
    // Arama artık DB'de (yukarıya bak) — burada İKİNCİ bir filtre YOK.
    // İki filtre iki gerçek üretir; biri değişince diğeri sessizce sapardı.
    const filteredData = mappedData;

    // S-06 dalga-2 — Item-Terminal vitrini içerik i18n (tek toplu sorgu).
    await hydrateRows('ITEM', locale, filteredData,
      row => row.itemId,
      (row, tr) => { if (tr.description) row.description = tr.description; });

    // SESSİZ TAVAN YASAĞI: `take` toplama SONRASI uygulanır, yani bu sorgu
    // TÜM açık emirleri çeker. Bugün 125 satır — sorun değil. Ama sayı
    // tavana yaklaşırsa bunu ÖNCEDEN bilmek gerekir; sessizce yavaşlayan bir
    // vitrin, kırılana kadar kimsenin bakmadığı yerdir.
    if (deployments.length > take * 5) {
      logger.warn('storeItem.list.unbounded', {
        fetched: deployments.length,
        distinctItems: byItem.size,
        take,
        note: 'toplama sonrası kırpma — gerçek sayfalama gerekiyor',
      });
    }
    logger.info('storeItem.list.success.proxy', { count: filteredData.length });
    return { data: filteredData, cursor: null };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItemProxy');
  }
};

export const bidStoreItem = async (command: unknown) => {
  try {
    const data = bidStoreItemCommandSchema.parse(command);
    logger.debug('storeItem.bid.start.proxy', { ...data });
    ensurePermission('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });

    // Split-brain fix (#6/#7): "bid" = order-book BUY LIMIT order. storeItemId artık bir
    // MarketDeployment SELL listing id'si; bidder'ın fiyatından aynı item için BUY LIMIT
    // order yerleştirilir (order book otomatik eşleştirir). Eski StoreItemBid offer/accept
    // modeli order-book ile uyumsuzdu (StoreItemBid.storeItemId FK'sı StoreItem'a bağlı,
    // create artık MarketDeployment id ile FK-violation verirdi) — order-book BUY order'a
    // dönüştürüldü; reservation createMarketDeployment içinde yapılır.
    const listing = await prisma.marketDeployment.findUnique({
      where: { id: data.storeItemId },
      select: { side: true, status: true, techNetworkId: true, remainingQty: true, userId: true },
    });
    if (!listing || listing.side !== 'SELL') throw new HttpError(404, 'Listing not found');
    if (listing.userId === data.bidderId) {
      throw new HttpError(400, 'Seller cannot bid on own listing');
    }

    // ÖLÜ İLANA TEKLİF — SATIN ALMA YOLUNDA KAPATILAN HATANIN İKİZİ (2026-08-17).
    //
    // `purchaseStoreItem` (yukarıda, :269-282) tam bu kırığı 2026-08-11'de
    // kapattı ve gerekçesini yazdı. Teklif yolu ise DOKUNULMADAN kaldı —
    // `tests/store/store.item.bid.test.ts` başlığı bunu *"ÜRETİM BULGUSU
    // (düzeltilmedi)"* diye kayda geçirmişti. Ölçüldü, hâlâ açıktı ve
    // İKİ YARISI DA duruyordu:
    //   1. `select`te `status` YOKTU → CANCELLED/FILLED ilana teklif geçiyordu
    //   2. `Math.max(1, remainingQty)` → kalan 0 iken bile 1 adetlik emir
    //
    // Bedeli sadece boş bir emir değil: `createMarketDeployment` teklifi
    // yerleştirirken oyuncunun P1X'ini REZERVE eder. Yani oyuncu, artık var
    // olmayan bir ilana teklif verip parasını kilitliyor ve o emri bulup elle
    // iptal etmedikçe geri alamıyordu. "Para alındı, ürün yok" sınıfı.
    //
    // Artık teklif de yalnız GERÇEKTEN alınabilir ilana gider; ölü ilan 404 —
    // alıcı için kaybolmuş ilanla iptal edilmiş ilan aynı şeydir.
    const biddable =
      (listing.status === 'OPEN' || listing.status === 'PARTIAL') && listing.remainingQty > 0;
    if (!biddable) throw new HttpError(404, 'Listing not found');

    const qty = Math.floor(listing.remainingQty);
    const order = await createMarketDeployment({
      userId: data.bidderId,
      techNetworkId: listing.techNetworkId,
      side: 'BUY',
      type: 'LIMIT',
      price: String(data.bid),
      quantity: qty,
    });

    logger.info('storeItem.bid.success.proxy', { orderId: order.data.id, bidderId: data.bidderId });
    return { data: order.data };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItemBid');
  }
};
