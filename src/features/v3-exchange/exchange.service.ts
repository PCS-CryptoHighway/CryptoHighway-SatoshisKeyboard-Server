/**
 * 🔒 V3 EXCHANGE — KARANLIK, VE AÇILMADAN ÖNCE ÜÇ BORÇ KAPANMALI (2026-08-28).
 *
 * Bu modül `LFA_ONLY_LAUNCH` arkasında mount ediliyor (`app.ts`) ve prod'da
 * o bayrak AÇIK ⇒ uçlar bugün **404**. Aşağıdakiler bu yüzden CANLI kusur
 * değil, **FLIP ENGELİ**dir: bayrak çevrildiği an üçü birden canlıya çıkar.
 *
 * Kural-bazlı tarama bulmuştu: `transferUserItem`i çağıran ÜÇ yüzey var
 * (hediye · takas · pazar) ama bu modül `userItem`ı DOĞRUDAN yazıyor —
 * yani ortak kapıdan geçmiyor.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 🔴 BORÇ 1 — §4h RAYI AÇIK.
 *   `listObject` `origin`e HİÇ bakmıyor, `buyObject` `origin` YAZMIYOR.
 *   Kural `transferUserItem`in İÇİNE taşınmıştı tam da bu yüzden: gerçek
 *   parayla alınmış (`origin: PURCHASE`) bir kopya, P1X karşılığı el
 *   değiştirebilir ⇒ nakit→oyun-içi-para aklama rayı yeniden açılır.
 *
 * 🔴 BORÇ 2 — SEVİYE YOK OLUYOR.
 *   `ExchangeOrder`da `level` kolonu YOK; `listObject` satıcının satırını
 *   `delete` ediyor (seviye onunla gidiyor) ve `buyObject` alıcıya
 *   `level: 0` açıyor. Dövülmüş bir item satıldığında **taban item'a
 *   dönüşür** — oyuncunun emeği sessizce silinir.
 *
 * 🔴 BORÇ 3 — İPTAL YOLU YOK, İTEM KALICI GİDİYOR.
 *   `status` yorumu `CANCELLED` diyor ama ne fonksiyon ne rota var; süre
 *   dolumu işi de yok. `listObject` item'ı SİLİYOR ⇒ kimse satın almazsa
 *   oyuncu item'ını **geri alamaz**. Emanet, geri dönüşü olmayan bir imhaya
 *   dönüşmüş durumda.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ⚠ AÇILIŞ ÖN KOŞULU (tek satır bayrak çevirmek YETMEZ):
 *   1. Transfer `transferUserItem` üzerinden geçer (§4h kapısı miras alınır)
 *   2. `ExchangeOrder` seviyeyi taşır ve alıcıya AYNEN aktarılır
 *   3. İptal + süre dolumu yolu vardır ve item'ı sahibine GERİ verir
 *
 * Bu mühür `tests/store/exchange-flip-engeli.test.ts` ile çivili: uç
 * koşulsuz mount edilirse ya da borçlar kapanmadan bayrak kalkarsa nöbet
 * KIRMIZI yanar. Mühür silinmez — korunan şey kod değil, ÖN KOŞUL.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';

const TAX_RATE = 0.10; // 10% burn for inflation control

export const listObject = async (userId: string, userItemId: string, priceP1x: number) => {
  if (priceP1x <= 0) throw new HttpError(400, 'price_must_be_positive');

  const userItem = await prisma.userItem.findFirst({
    where: { id: userItemId, userId },
  });
  if (!userItem) throw new HttpError(404, 'item_not_found');

  const order = await prisma.$transaction(async (tx) => {
    await tx.userItem.delete({ where: { id: userItemId } });

    return tx.exchangeOrder.create({
      data: {
        sellerId: userId,
        userItemId,
        itemId: userItem.itemId,
        priceP1x,
        status: 'LISTED',
      },
    });
  });

  logger.info('[Exchange] listed', { userId, orderId: order.id, priceP1x });
  return order;
};

export const buyObject = async (buyerId: string, orderId: string) => {
  const order = await prisma.exchangeOrder.findUnique({ where: { id: orderId } });
  if (!order || order.status !== 'LISTED') throw new HttpError(404, 'order_not_found');
  if (order.sellerId === buyerId) throw new HttpError(400, 'cannot_buy_own_item');

  const buyerMemoryCore = await prisma.memoryCore.findUnique({ where: { userId: buyerId } });
  if (!buyerMemoryCore || Number(buyerMemoryCore.p1xBalance) < order.priceP1x) {
    throw new HttpError(400, 'insufficient_p1x');
  }

  const taxAmount = Math.floor(order.priceP1x * TAX_RATE);
  const sellerAmount = order.priceP1x - taxAmount;

  const result = await prisma.$transaction(async (tx) => {
    // Deduct from buyer
    await tx.memoryCore.update({
      where: { userId: buyerId },
      data: { p1xBalance: { decrement: order.priceP1x } },
    });

    // Pay seller (minus tax)
    await tx.memoryCore.update({
      where: { userId: order.sellerId },
      data: { p1xBalance: { increment: sellerAmount } },
    });

    // Transfer item to buyer
    await tx.userItem.create({
      data: {
        userId: buyerId,
        itemId: order.itemId,
        level: 0,
      },
    });

    // Mark order completed
    return tx.exchangeOrder.update({
      where: { id: orderId },
      data: { buyerId, status: 'SOLD', soldAt: new Date() },
    });
  });

  logger.info('[Exchange] sold', {
    orderId,
    buyerId,
    sellerId: order.sellerId,
    price: order.priceP1x,
    tax: taxAmount,
  });

  return result;
};
