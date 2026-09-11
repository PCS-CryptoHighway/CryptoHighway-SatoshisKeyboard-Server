/**
 * AV DEFTERİ (THE HUNT) — teslim noktasında HAVUZ DARALTMA (2026-09-10 · 21.6).
 *
 * ═══ NE ═══════════════════════════════════════════════════════════════════
 * Oyuncu ulaşamadığı şeyi HEDEFİM diye işaretler (niyet KAYDEDİLİR). Havuz,
 * KAZANILMIŞ teslim noktasında — LFA sıralama ödülü işçisi
 * `grantRewardItem` (`lfa-leaderboard-reward.worker.ts`,
 * `items[Math.floor(Math.random() * items.length)]`) — ilan edilen ailenin
 * lehine daraltılır. Kademe / oran / sıra DEĞİŞMEZ; yalnız kazanılmış
 * kademenin İÇİNDEKİ eşya seçimi hedefe yönelir. Rastgele seçim yine yapılır,
 * yalnız daha dar bir havuzdan.
 *
 * ═══ NE DEĞİL ════════════════════════════════════════════════════════════
 *  · LFA DROP havuzu DEĞİL: `lfa.drop.ts#resolveTieredDrop` AYNI ŞEKİLLİ
 *    ikinci havuzdur ve DONUK — bu modül oradan İÇE ALINMAZ (test çiviler).
 *  · Pity/garanti sayacı DEĞİL: ocağımız zaten %100 garantili (Quantum
 *    Reforge); telafi edilecek rastgelelik yok.
 *  · Satılan bir şey DEĞİL: aile, slot, hak — hiçbiri Gold/nakitle alınmaz.
 *  · Consumable kademe (Basic 26-100: GOLD/scroll) DARALTILMAZ — orada aile
 *    yoktur; çağıran `daraltmaUygulanirMi(tier.consumableOnly)` ile sorar.
 *
 * ═══ SAF DOSYA ═══════════════════════════════════════════════════════════
 * Prisma/Redis/kuyruk YOK (`periyot-etiketi.ts` deseni): daraltma bir
 * kümeler işlemidir, test canlı bağlantıya bağlanmaz.
 *
 * ═══ SÖZLEŞME (iOS aynası: AvDefteriCekirdegi.swift#AileAnahtari) ═══════
 *   aile anahtarı:  `set:<PREFIX>` (BUSHIDO / TEMPEST / TETSU) · `keys`
 *                   (KEYBOARD ve *_KEYS) · `item:<CODE>` (tekil)
 *   basamaklar:     ① aile ∖ sahip olunan → ② aile → ③ tam havuz
 *   değişmezler:    çıktı ⊆ girdi · boş olmayan girdi boş çıkmaz · girdi
 *                   sırası korunur · aile yoksa girdi aynen ('tam')
 *
 * 🅿 PARK-UC: sunucuda hedef modeli YOK (`StoreItemBid` P1X rezerve eden bir
 *   teklif, niyet değil). Worker ilanı OKUYAMADIĞI için bu modül HENÜZ
 *   kabloya bağlı değil — sahte kablo çekilmedi ("kod canlıda ≠ çalıştı").
 *   Model gelince `grantRewardItem` içinde tek satır:
 *     const { havuz } = havuzuDaralt(items, aile, sahipOlunanKodlar);
 *     const chosen = havuz[Math.floor(Math.random() * havuz.length)];
 */

export const SET_ONEKLERI = ['BUSHIDO', 'TEMPEST', 'TETSU'] as const;

export type HedefTuru = 'kilitli-relic' | 'kervan-ilani' | 'klavye' | 'paket';

export type DaraltmaBasamagi = 'aile-sahipsiz' | 'aile' | 'tam' | 'daraltma-yok';

export interface HavuzEsyasi {
  itemCode: string;
}

export interface DaraltmaSonucu<T extends HavuzEsyasi> {
  havuz: T[];
  basamak: DaraltmaBasamagi;
}

export function klavyeMi(itemCode: string): boolean {
  return itemCode === 'KEYBOARD' || itemCode.endsWith('_KEYS');
}

export function setOneki(itemCode: string): string | null {
  const i = itemCode.indexOf('_');
  if (i < 0) return null;
  const onek = itemCode.slice(0, i);
  return (SET_ONEKLERI as readonly string[]).includes(onek) ? onek : null;
}

/**
 * Hedeften aile anahtarı. Paket → null (teslim havuzunda değildir).
 * Klavye türü her zaman `keys`; kervan ilanı önce set, sonra keys, sonra tekil.
 */
export function aileAnahtari(tur: HedefTuru, hedefKodu: string): string | null {
  switch (tur) {
    case 'paket':
      return null;
    case 'klavye':
      return 'keys';
    case 'kilitli-relic': {
      const onek = setOneki(hedefKodu);
      return onek ? `set:${onek}` : `item:${hedefKodu}`;
    }
    case 'kervan-ilani': {
      const onek = setOneki(hedefKodu);
      if (onek) return `set:${onek}`;
      if (klavyeMi(hedefKodu)) return 'keys';
      return `item:${hedefKodu}`;
    }
    default:
      return null;
  }
}

/** Bilinmeyen aile şekli üye VERMEZ (fail-closed). */
export function aileUyesiMi(itemCode: string, aile: string): boolean {
  if (aile === 'keys') return klavyeMi(itemCode);
  if (aile.startsWith('set:')) return itemCode.startsWith(`${aile.slice(4)}_`);
  if (aile.startsWith('item:')) return itemCode === aile.slice(5);
  return false;
}

/** Daraltma yalnız EŞYA kademelerinde: consumable (Basic) havuzuna DOKUNULMAZ. */
export function daraltmaUygulanirMi(consumableOnly: boolean): boolean {
  return !consumableOnly;
}

/**
 * Havuzu ilan edilen ailenin lehine daraltır. Girdi sırası korunur, hiçbir
 * eşya EKLENMEZ, boş olmayan girdi boş ÇIKMAZ.
 */
export function havuzuDaralt<T extends HavuzEsyasi>(
  havuz: readonly T[],
  aile: string | null,
  sahipOlunanKodlar: ReadonlySet<string> = new Set(),
): DaraltmaSonucu<T> {
  if (!aile) return { havuz: [...havuz], basamak: 'daraltma-yok' };

  const aileHavuzu = havuz.filter(e => aileUyesiMi(e.itemCode, aile));
  if (aileHavuzu.length === 0) return { havuz: [...havuz], basamak: 'tam' };

  const sahipsiz = aileHavuzu.filter(e => !sahipOlunanKodlar.has(e.itemCode));
  if (sahipsiz.length > 0) return { havuz: sahipsiz, basamak: 'aile-sahipsiz' };

  return { havuz: aileHavuzu, basamak: 'aile' };
}
