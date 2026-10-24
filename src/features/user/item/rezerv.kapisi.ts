/**
 * PAZARDAKİ KOPYA PAZARDA KALIR — rezerv kapısı (DERSLER KARAR 130 b · Blok 425b).
 *
 * Ölçüm 424 R1/T1: ilandaki satır Reforge ya da aktarımla pazardan kaçıyordu. Satır
 * silinince rezervasyon Cascade ile gidiyor, emir OPEN kalıyordu; her alım
 * `STOCK_INVARIANT_VIOLATED` ile düşüyor, arkadaki geçerli ilanlar da satılamıyordu.
 * Kural: adedi azaltan her geçit `quantity − aktif rezerv ≥ istenen` sorar, değilse
 * reddeder. Rezerv düşürülmez — ilan oyuncunun verdiği sözdür, yan kapıdan bozulmaz.
 * Geçitler: `transferUserItem`, `consumeUserItemByCode`, refinement `burnItem` +
 * `refineItem` hedefi, SK `hediyeGonder`. Eşleştirme teslimi bu kapıdan geçmez
 * (rezervi kendisi tüketir: `matching.engine.ts` `dusRezerveStok`).
 *
 * Metin onay 110 ile onaylı (DENETIM-TR-ONAY-110, 2 ONAY); defter `tests/marketplace/pazar-rezerv-425b.defter.ts`. Yazan onaylamaz.
 */
import { MarketItemReservationStatus, Prisma, UserItemReservationStatus } from '@prisma/client';
import { oyuncuHatasi } from '../../../core/types/error';

export const PAZAR_REZERV_KODU = 'ITEM_RESERVED_ON_MARKET';

export const PAZAR_REZERV_METNI = 'Listed copies stay on the market until the listing ends.';

export const PAZAR_REZERV_METNI_TR = 'Listelenen kopya, ilan bitene kadar pazarda kalır.';

type RezervDb = Pick<Prisma.TransactionClient, 'userItemReservation' | 'marketItemReservation'>;

/**
 * Satırın aktif rezervi: eski vitrin + pazar (V2), tüketilen düşülmüş. `availableQuantity`
 * hesabının TEK kopyası — detay uçları ve kapı aynı sayıyı söyler.
 * `marketE8`: coin satırı için pazar rezervinin E8 kalanı (ham, negatif olabilir).
 */
export async function aktifRezerv(db: RezervDb, userItemId: string): Promise<{ adet: number; marketE8: bigint }> {
  const [vitrin, pazar] = await Promise.all([
    db.userItemReservation.aggregate({
      where: { userItemId, status: UserItemReservationStatus.ACTIVE },
      _sum: { quantity: true, consumedQuantity: true },
    }),
    db.marketItemReservation.aggregate({
      where: { userItemId, status: MarketItemReservationStatus.ACTIVE },
      _sum: { quantity: true, consumedQuantity: true, quantityE8: true, consumedQuantityE8: true },
    }),
  ]);
  const vitrinHold = Math.max((vitrin._sum.quantity ?? 0) - (vitrin._sum.consumedQuantity ?? 0), 0);
  const pazarHold = Math.max((pazar._sum.quantity ?? 0) - (pazar._sum.consumedQuantity ?? 0), 0);
  return {
    adet: vitrinHold + pazarHold,
    marketE8: (pazar._sum.quantityE8 ?? 0n) - (pazar._sum.consumedQuantityE8 ?? 0n),
  };
}

/**
 * `db` çağıranın işlemidir: satır kilitlenir (ilan rezervasyonu da aynı satırı kilitler,
 * `market.deployment.service.ts` SATIR KİLİDİ), kontrol ile düşüm aynı işlemde kalır.
 * Satır yoksa sessiz döner — yokluğun hatası çağıranın kendi dürüst kodudur.
 */
export async function pazarRezervKapisi(
  db: RezervDb & Pick<Prisma.TransactionClient, 'userItem' | '$queryRaw'>,
  userItemId: string,
  istenen: number,
): Promise<void> {
  await db.$queryRaw`SELECT id FROM "UserItem" WHERE id = ${userItemId} FOR UPDATE`;
  const satir = await db.userItem.findUnique({ where: { id: userItemId }, select: { quantity: true } });
  if (!satir) return;
  const { adet } = await aktifRezerv(db, userItemId);
  if (adet > 0 && satir.quantity - adet < istenen) {
    throw oyuncuHatasi(
      409,
      PAZAR_REZERV_KODU,
      { userItemId, quantity: satir.quantity, reserved: adet, requested: istenen },
      { en: PAZAR_REZERV_METNI, tr: PAZAR_REZERV_METNI_TR },
    );
  }
}
