import prisma, { TxOnly } from '../../core/config/db';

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
