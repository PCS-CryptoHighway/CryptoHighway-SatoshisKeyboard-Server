/**
 * 🔒 V3 EXCHANGE — KARANLIK, VE ÜÇ BORÇ 2026-08-31'DE KAPANDI.
 *
 * Bu modül `LFA_ONLY_LAUNCH` arkasında mount ediliyor (`app.ts`) ve prod'da
 * o bayrak AÇIK ⇒ uçlar bugün **404**. Aşağıdaki kusurlar bu yüzden CANLI
 * değil, **FLIP ENGELİ**ydi: bayrak çevrildiği an üçü birden canlıya çıkardı.
 *
 * ═══ ÖLÇÜM İŞİ DÖRTTE BİRİNE İNDİRDİ ═════════════════════════════════════
 * Rapor "modülün fiilen yeniden yazımı" diyordu. **Yanlıştı.** Kanonik kapı
 * `transferUserItem` (`user/item/user.item.service.ts`) altı kusurun
 * **DÖRDÜNÜ** zaten çözüyor:
 *   · `origin === 'PURCHASE'` reddi        → §4h nakit→Gold aklama rayı
 *   · alıcıya **aynı seviyede** `upsert`   → seviye kaybı + P2002→500
 *   · `updateMany` + `count` ile düşüm     → `delete`in yığın imhası
 * ⇒ İş bir yeniden yazım değil, **RAYA BAĞLAMA**.
 *
 * ═══ KAPANAN ALTI KUSUR ══════════════════════════════════════════════════
 *  1. ÇİFT SATIŞ YARIŞI — `status` kontrolü tx DIŞINDAydı ve `update`
 *     KOŞULSUZDU ⇒ iki eşzamanlı alım: ikisi de öder, satıcı İKİ KEZ tahsil
 *     eder. ⇒ Sahiplenme **transaction'ın İLK yazısı** oldu
 *     (`updateMany` + `status: 'LISTED'` koşulu + `count === 0` → 409).
 *  2. CÜZDAN FASADI BAYPASI — `tx.memoryCore.update({ p1xBalance })` doğrudan
 *     yazıyordu: kilit yok, havuz yok, **defter satırı hiç doğmuyordu**.
 *     ⇒ `applyMutationTx`. (K-16'nın derleyici kapısı bunu göremezdi: modül
 *     fasadı hiç çağırmıyordu. Kapı artık var:
 *     `tests/memoryCore/cuzdan-tek-kapi.test.ts`.)
 *  3. TOCTOU BAKİYE — bakiye transaction'dan ÖNCE okunuyordu. ⇒ Okuma da
 *     düşüm de fasadın içinde, kilit altında.
 *  4. ITEM KAYBI — `listObject` `userItem.delete()` ile **tüm yığını**
 *     siliyordu. ⇒ İlan artık **hiçbir şey silmez**; item satıcıda kalır.
 *  5. P2002 → 500 — alıcıda o item zaten varsa `create` patlıyordu.
 *     ⇒ `transferUserItem` `upsert` kullanıyor; çakışma imkânsız.
 *  6. İPTAL YOLU YOK — item süresiz rehindi. ⇒ `cancelObject` +
 *     `expireOverdueOrders`. Ve emanet hiç kurulmadığı için "geri verme"
 *     diye bir iş kalmadı: item zaten sahibindeydi.
 *
 * ═══ NEDEN EMANET KURULMADI (karar, ihmal değil) ═════════════════════════
 * Pazarın emanet mekanizması `UserItemReservation`dır — ama o model
 * `storeItemId` ZORUNLU ve `@@unique([storeItemId])` taşıyor, yani **pazara
 * özel**. Exchange'e takmak için sahte bir `StoreItem` uydurmak gerekirdi.
 * ⇒ Emanet **hiç kurulmadı**: item satıcıda kalır, transfer satış ANINDA ve
 * ATOMİK olur. Bu, BORÇ 3'ü bir mekanizma eklemekle değil **ortadan
 * kaldırmakla** çözer — kimse almazsa oyuncu zaten item'ını kaybetmemiştir.
 *
 * ⚠ HAYALET İLAN dürüstçe ele alınır: satıcı item'ı başka yolla harcarsa
 * `transferUserItem` düşer ve TÜM transaction geri sarılır (alıcının parası
 * dahil). Alıcı 409 alır ve ilan `EXPIRED`e çekilir — sessizce başarısız
 * olmaz.
 *
 * ⚠ BAYRAK ÇEVRİLMEDİ. Mühür `tests/store/exchange-flip-engeli.test.ts` ve
 * `tests/memoryCore/cuzdan-tek-kapi.test.ts` ile çivili; açılış ayrı bir
 * karardır.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import { applyMutationTx } from '../memoryCore/economy.service';
import { skAktarimKapisi, transferUserItem } from '../user/item/user.item.service';

const TAX_RATE = 0.1; // %10 yakım — enflasyon kontrolü

/** İlan ömrü. Süresiz ilan, satıcı item'ı harcadığında hayalete döner. */
const ILAN_OMRU_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * ⚠ FİYAT POZİTİF TAMSAYI. `priceP1x` şemada `Int` — ondalık gelirse Prisma
 * ham bir hata atardı (500). Kapı burada, ve §9a-1'in emsalidir: ondalık
 * miktar defter/cüzdan asimetrisi üretir.
 */
function fiyatDogrula(priceP1x: number): void {
  if (!Number.isInteger(priceP1x) || priceP1x <= 0) {
    throw new HttpError(400, 'price_must_be_positive_integer');
  }
}

export const listObject = async (userId: string, userItemId: string, priceP1x: number) => {
  fiyatDogrula(priceP1x);

  const userItem = await prisma.userItem.findFirst({
    where: { id: userItemId, userId },
    select: { id: true, itemId: true, level: true, quantity: true, origin: true, item: { select: { itemCode: true } } },
  });
  if (!userItem) throw new HttpError(404, 'item_not_found');
  if (userItem.quantity < 1) throw new HttpError(400, 'insufficient_quantity');

  // 🔴 §4h RAYI İLAN NOKTASINDA DA SORULUR — ama bu bir TEKRAR değil, ERKEN
  // CEVAPTIR: asıl kapı `transferUserItem`in içindedir ve satışta yine koşar.
  // Burada sormak, oyuncuyu satılamayacak bir ilanla oyalamamak içindir.
  if (userItem.origin === 'PURCHASE') {
    throw new HttpError(
      400,
      'Purchased items cannot be listed',
      undefined,
      'PURCHASED_ITEM_NOT_TRANSFERABLE',
    );
  }
  // SK klavye/Master/kozmetik: aynı erken cevap (DERSLER KARAR 46).
  skAktarimKapisi(userItem.item.itemCode);

  // ⚠ ITEM SİLİNMEZ. Eski kod `userItem.delete()` ile TÜM YIĞINI siliyordu;
  // emanet kurmadığımız için ilan artık yalnız bir NİYET kaydıdır.
  const order = await prisma.exchangeOrder.create({
    data: {
      sellerId: userId,
      userItemId,
      itemId: userItem.itemId,
      level: userItem.level,
      priceP1x,
      status: 'LISTED',
      expiresAt: new Date(Date.now() + ILAN_OMRU_MS),
    },
  });

  logger.info('exchange.listed', { userId, orderId: order.id, priceP1x, level: userItem.level });
  return order;
};

export const buyObject = async (buyerId: string, orderId: string) => {
  const result = await prisma.$transaction(async tx => {
    // 1) SAHİPLENME — transaction'ın İLK yazısı. Para ve item HENÜZ hareket
    //    etmez. İki eşzamanlı alımdan yalnız biri 1 satır günceller.
    const sahiplenme = await tx.exchangeOrder.updateMany({
      where: { id: orderId, status: 'LISTED' },
      data: { buyerId, status: 'SOLD', soldAt: new Date() },
    });

    if (sahiplenme.count === 0) {
      // Ayrıştır: yok mu, kapanmış mı? "Bulunamadı" ile "kapıldı" farklı
      // gerçeklerdir ve oyuncuya farklı şey söylerler.
      const mevcut = await tx.exchangeOrder.findUnique({
        where: { id: orderId },
        select: { status: true },
      });
      if (!mevcut) throw new HttpError(404, 'order_not_found');
      throw new HttpError(409, 'order_no_longer_available', undefined, 'EXCHANGE_RACE');
    }

    const order = await tx.exchangeOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (order.sellerId === buyerId) throw new HttpError(400, 'cannot_buy_own_item');

    const taxAmount = Math.floor(order.priceP1x * TAX_RATE);
    const sellerAmount = order.priceP1x - taxAmount;

    // 2) PARA TEK KAPIDAN — kilit + havuz + defter + DB-seviyesi idempotency.
    //    Bakiye yetersizse fasad reddeder ve TÜM transaction geri sarılır
    //    (sahiplenme dahil) ⇒ ilan yeniden satılabilir olur.
    await applyMutationTx(tx, {
      userId: buyerId,
      kind: 'MARKET_FILL',
      source: 'GAMEPLAY',
      deltaP1x: -order.priceP1x,
      pool: 'MAIN',
      idempotencyKey: `exchange:buy:${order.id}`,
      refId: order.id,
    });
    await applyMutationTx(tx, {
      userId: order.sellerId,
      kind: 'MARKET_FILL',
      source: 'GAMEPLAY',
      deltaP1x: sellerAmount,
      pool: 'MAIN',
      idempotencyKey: `exchange:sell:${order.id}`,
      refId: order.id,
    });

    // 3) ITEM KANONİK KAPIDAN — §4h rayı, seviye korunumu ve `upsert` (P2002
    //    imkânsız) MİRAS ALINIR. Satıcı item'ı elden çıkardıysa burada düşer
    //    ve her şey geri sarılır: sessiz bir yarım-satış olamaz.
    await transferUserItem(tx, {
      fromUserItemId: order.userItemId,
      toUserId: buyerId,
      itemId: order.itemId,
      quantity: 1,
    });

    return order;
  });

  logger.info('exchange.sold', {
    orderId: result.id,
    buyerId,
    sellerId: result.sellerId,
    price: result.priceP1x,
    tax: Math.floor(result.priceP1x * TAX_RATE),
  });

  return result;
};

/**
 * İPTAL — satıcı ilanını geri çeker.
 *
 * ⚠ Emanet kurulmadığı için "item'ı geri ver" diye bir iş YOKTUR: item zaten
 * satıcıdaydı. İptal yalnız ilanı kapatır. Sahiplenme-ilk desen burada da
 * geçerli: iki eşzamanlı iptal ikinci kez kapatmaz.
 */
export const cancelObject = async (userId: string, orderId: string) => {
  const kapanis = await prisma.exchangeOrder.updateMany({
    where: { id: orderId, sellerId: userId, status: 'LISTED' },
    data: { status: 'CANCELLED' },
  });

  if (kapanis.count === 0) {
    const mevcut = await prisma.exchangeOrder.findUnique({
      where: { id: orderId },
      select: { sellerId: true, status: true },
    });
    if (!mevcut) throw new HttpError(404, 'order_not_found');
    if (mevcut.sellerId !== userId) throw new HttpError(403, 'not_your_order');
    throw new HttpError(409, 'order_no_longer_cancellable');
  }

  logger.info('exchange.cancelled', { userId, orderId });
  return { cancelled: true };
};

/**
 * SÜRE DOLUMU — süresi geçmiş ilanları kapatır.
 *
 * ⚠ Toplu ve idempotent: `status: 'LISTED'` koşulu ikinci koşuda 0 satır
 * günceller. Cron'a bağlanması ayrı bir karardır; fonksiyon çağrılabilir
 * olduğu için nöbet onu doğrudan ölçebilir.
 */
export const expireOverdueOrders = async (now: Date = new Date()) => {
  const sonuc = await prisma.exchangeOrder.updateMany({
    where: { status: 'LISTED', expiresAt: { not: null, lte: now } },
    data: { status: 'EXPIRED' },
  });
  if (sonuc.count > 0) logger.info('exchange.expired', { count: sonuc.count });
  return { expired: sonuc.count };
};
