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
 * ✅ PARK KALKTI (2026-09-12): hedef modeli indi (`UserHunt`) ve worker artık
 *   ilanı OKUYABİLİYOR. Kablo `grantRewardItem` içinde, tek çağrı:
 *     `kategoriyeDaralt(items, hedefKategorileri, sahipOlunanKodlar)`.
 *
 * ⚠ İKİ EKSEN VAR ve İKİSİ AYNI ŞEY DEĞİL:
 *   · `havuzuDaralt(...)` — AİLE ANAHTARI ekseni (`set:BUSHIDO` · `keys` ·
 *     `item:CODE`). Kod ÖNEKİNE bakar ve öneki bir LİSTEDEN okur
 *     (`SET_ONEKLERI`). Dördüncü bir kimlik hattı doğduğu gün o listeye
 *     girmediği için SESSİZCE dışarıda kalır — bu, içerik kanonunun
 *     `kodListesi: null` diye yasakladığı şeklin ta kendisidir.
 *   · `kategoriyeDaralt(...)` — `Item.categoryId` ekseni. Kanon `yontem:
 *     'TIP'` ve `eksenAlani: 'Item.categoryId'` diyor; kablo BUNU kullanır.
 *   Aile anahtarı DURUYOR çünkü tekil hedef (`item:CODE`) ve klavye ailesi
 *   hâlâ kod şeklinden okunuyor; ama TESLİM NOKTASININ ekseni kategoridir.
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

/** Kategori ekseninde daraltılabilir eşya — `Item.categoryId` canlı kolondur. */
export interface KategoriliEsya extends HavuzEsyasi {
  categoryId?: string | null;
}

/**
 * Havuzu İLAN EDİLEN HEDEFLERİN KATEGORİLERİ lehine daraltır.
 *
 * Eksen TİPTİR (`Item.categoryId`), kod listesi DEĞİL: elle yazılan bir kod
 * listesi, listeye girmeyen canlı kardeş tipi SESSİZCE dışarıda bırakır
 * ([[feedback_muhur_kapsami_tiptir]]).
 *
 * 🔴 DARALTMA HAK YEMEZ. `grantRewardItem` boş havuzda `null` döner ve bu
 *   KAZANILMIŞ ÖDÜLÜN KAYBI demektir. Bu yüzden ilan edilen kategoride o
 *   kademede eşya yoksa daraltma DÜŞER ve TAM havuz kullanılır. Sessiz kayıp
 *   ağırlık merdiveninin birinci sırasıdır.
 *
 * Basamaklar: ① kategori ∖ sahip olunan → ② kategori → ③ tam havuz.
 * Değişmezler: çıktı ⊆ girdi · boş olmayan girdi boş çıkmaz · girdi sırası
 * korunur · kategori yoksa girdi AYNEN döner.
 */
export function kategoriyeDaralt<T extends KategoriliEsya>(
  havuz: readonly T[],
  kategoriler: readonly string[],
  sahipOlunanKodlar: ReadonlySet<string> = new Set(),
): DaraltmaSonucu<T> {
  const kume = new Set(kategoriler.filter(k => typeof k === 'string' && k.length > 0));
  if (kume.size === 0) return { havuz: [...havuz], basamak: 'daraltma-yok' };

  const aileHavuzu = havuz.filter(e => e.categoryId != null && kume.has(e.categoryId));
  if (aileHavuzu.length === 0) return { havuz: [...havuz], basamak: 'tam' };

  const sahipsiz = aileHavuzu.filter(e => !sahipOlunanKodlar.has(e.itemCode));
  if (sahipsiz.length > 0) return { havuz: sahipsiz, basamak: 'aile-sahipsiz' };

  return { havuz: aileHavuzu, basamak: 'aile' };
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
