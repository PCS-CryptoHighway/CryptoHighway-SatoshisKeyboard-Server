/**
 * EŞYA ADI — TEK KAYNAK Server kataloğu (DB `Item.name`) · KARAR 105 (DERSLER satır 290)
 *
 * Denetim 287 (`DENETIM-ESYA-AD-2026-10-15.md` §B-2): paket DTO'ları `itemsJson`
 * satırında yalnız `{itemCode, quantity, level}` gönderiyordu; istemci adı koddan
 * üretiyordu ("Itm 001", "Refinement Boost Scroll", "Atack Master"). KARAR 105:
 * istemci ad ÜRETMEZ, sunucunun verdiği adı okur (`name ?? itemCode`).
 *
 * Bu modül yalnız OKUR (tek `findMany`). Satıra **add-only** `name` ekler:
 * eski alanlar aynen kalır; katalogda karşılığı olmayan kodda `name: null`
 * (sunucu ad uydurmaz — istemci kodu olduğu gibi gösterir).
 */
import prisma from '../../core/config/db';

/** `itemsJson` içindeki eşya kodları (dizi değilse ya da satır bozuksa atlanır). */
export function paketKodlari(itemsJson: unknown): string[] {
  if (!Array.isArray(itemsJson)) return [];
  const kodlar: string[] = [];
  for (const satir of itemsJson) {
    const kod = (satir as { itemCode?: unknown } | null)?.itemCode;
    if (typeof kod === 'string') kodlar.push(kod);
  }
  return kodlar;
}

/** Kod → katalog adı (DB `Item.name`). Boş girdide sorgu atılmaz. */
export async function esyaAdlari(kodlar: Iterable<string>): Promise<Map<string, string>> {
  const tekil = [...new Set(kodlar)];
  if (tekil.length === 0) return new Map();
  const satirlar = await prisma.item.findMany({
    where: { itemCode: { in: tekil } },
    select: { itemCode: true, name: true },
  });
  return new Map(satirlar.map(s => [s.itemCode, s.name]));
}

/**
 * Paket satırlarına add-only `name`. Dizi olmayan değer ve `itemCode`suz satır
 * olduğu gibi döner (şekil değiştirilmez).
 */
export function paketSatirlarinaAd(itemsJson: unknown, adlar: Map<string, string>): unknown {
  if (!Array.isArray(itemsJson)) return itemsJson;
  return itemsJson.map(satir => {
    if (!satir || typeof satir !== 'object' || Array.isArray(satir)) return satir;
    const kod = (satir as { itemCode?: unknown }).itemCode;
    if (typeof kod !== 'string') return satir;
    return { ...(satir as Record<string, unknown>), name: adlar.get(kod) ?? null };
  });
}
