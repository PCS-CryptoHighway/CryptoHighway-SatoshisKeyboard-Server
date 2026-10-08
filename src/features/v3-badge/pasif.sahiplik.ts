import prisma, { TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { sendNotification } from '../notification/notification.service';

/** Uyuyan pasif bildirimi — şablon `src/seed/notification-templates.data.ts`. */
export const PASIF_UYKU_SABLONU = 'lfa_badge_passive_dormant';

/**
 * ROZET PASİFİNİN SAHİPLİĞİ — KARAR 67 (2026-10-07), tek doğruluk kaynağı
 * ENVANTERDİR.
 *
 * Pasif yalnız oyuncunun `quantity > 0` kopyası olan eşyadan seçilir ve o
 * eşyanın SAHİP OLUNAN EN YÜKSEK kopyasının seviyesinde çalışır. Paragon
 * (1000 + kuşanılı seviyeler) rozetin rütbesi ve çerçevesidir, eşya seviyesi
 * yerine geçmez. Kopya yoksa pasif UYUR (etki 0, `selectedPassive` durur;
 * silme yok — eksiltme yasak); kopya edinilince kendiliğinden uyanır.
 *
 * Bu dosya `lfa.service.ts` (etki) ve `badge.service.ts` (seçim + görünüm)
 * tarafından okunur; iki yer de AYNI soruyu AYNI sorguyla sorar ki iki
 * defter sessizce ayrışmasın. Başka bir şey import etmez (döngü yok).
 */
export type PasifDurumu = 'ACTIVE' | 'DORMANT';

/** Sahip olunan en yüksek kopyanın seviyesi; kopya yoksa `null`. */
export async function sahipOlunanEnYuksekSeviye(
  userId: string,
  itemCode: string,
  db: TxOnly | typeof prisma = prisma,
): Promise<number | null> {
  const satir = await db.userItem.findFirst({
    where: { userId, quantity: { gt: 0 }, item: { itemCode } },
    orderBy: { level: 'desc' },
    select: { level: true },
  });
  return satir ? (satir.level ?? 0) : null;
}

/** Modül havuzundan oyuncunun gerçekten SAHİP OLDUĞU eşya kodları. */
export async function sahipOlunanKodlar(
  userId: string,
  gameSlug: string,
  db: TxOnly | typeof prisma = prisma,
): Promise<Set<string>> {
  const satirlar = await db.userItem.findMany({
    where: { userId, quantity: { gt: 0 }, item: { game: { slug: gameSlug } } },
    select: { item: { select: { itemCode: true } } },
  });
  return new Set(satirlar.map(s => s.item.itemCode));
}

/**
 * UYKU DURUMUNU İŞLE — bir kez bildir, uyanınca işareti sil.
 *
 * `seviye === null` (kopya yok) → `UserBadge.dormantNoticedAt` NULL ise
 * `now()` yazılır ve zil bildirimi (`lfa_badge_passive_dormant`, SYSTEM)
 * atılır; işaret `updateMany` + `count` ile ATOMİK (iki eşzamanlı okuma iki
 * bildirim üretemez). `seviye !== null` → işaret NULL'a döner ki sonraki
 * kayıp yeniden bir kez bildirsin.
 *
 * ⚠ EN İYİ ÇABA: bildirim düşerse oyun akışı (tap, rozet okuma) DURMAZ;
 *   sebep loglanır. Çağıran `await` etmek zorunda değildir.
 */
export async function pasifUykuDurumunuIsle(
  userId: string,
  slot: number,
  itemCode: string,
  seviye: number | null,
): Promise<void> {
  try {
    if (seviye !== null) {
      await prisma.userBadge.updateMany({
        where: { userId, slot, dormantNoticedAt: { not: null } },
        data: { dormantNoticedAt: null },
      });
      return;
    }
    const isaret = await prisma.userBadge.updateMany({
      where: { userId, slot, selectedPassive: itemCode, dormantNoticedAt: null },
      data: { dormantNoticedAt: new Date() },
    });
    if (isaret.count !== 1) return; // zaten bildirildi (ya da seçim değişti)
    const item = await prisma.item.findUnique({ where: { itemCode }, select: { name: true } });
    await sendNotification({
      userId,
      topic: 'SYSTEM',
      templateKey: PASIF_UYKU_SABLONU,
      data: { item: item?.name ?? itemCode, itemCode, slot: String(slot) },
    });
    logger.info('badge.passive.dormant.notified', { userId, slot, itemCode });
  } catch (error) {
    logger.warn('badge.passive.dormant.notify_failed', { userId, slot, itemCode, error: String(error) });
  }
}
