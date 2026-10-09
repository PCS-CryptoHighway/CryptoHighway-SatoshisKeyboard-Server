/**
 * S-06 (2026-08-15) — BACKEND İÇERİK i18n OKUMA KATMANI.
 *
 * ESKİ KIRIK (Ö-2 canlı kanıtı): envanterde "Şafağın Mızrağı" (TR) ile
 * "Critical Overdrive" (EN) yan yana — içerik metni hardcoded ve dil
 * karışıktı. Y-09 (resolveLocale) yalnız OKUYUCUYU doğurdu; içerik hâlâ
 * tek dilliydi. Bu katman ikinci yarıyı kapatır: entity satırları EN
 * kaynak kalır, `ContentTranslation` tablosu locale başına betimleyici
 * alan çevirisi taşır, bu modül okuma anında tek toplu sorguyla giydirir.
 *
 * [K]/[Ç] YASASI (F3.1): adlar (name/itemCode) ÇEVRİLMEZ — yalnız
 * betimleyici alanlar (description) hydrate edilir. Ad çevirisi eklemek
 * bu modülün İŞİ DEĞİLDİR; envanterde tek-dilli ad garantisi buradan gelir.
 *
 * SÖZLEŞME:
 * - locale 'en' (veya boş) → SIFIR sorgu, passthrough (EN yol bedava kalır).
 * - Çevirisi olmayan satır → EN kaynak aynen kalır (fallback, boşluk değil).
 * - Tek findMany / çağrı — N+1 yok; id kümesi boşsa sorgu atlanır.
 */
import prisma from '../config/db';
import logger from '../config/logger';

// MISSION (2026-09-11): sinyal korpusu üreteci TR satırlarını `ContentTranslation`a
// yazıyordu ama hiçbir uç giydirmiyordu — "yazılır ama sunulmaz" (ajan bulgusu).
export type ContentEntityType = 'ITEM' | 'GAME' | 'MISSION';

/** entityId → { field: value } haritası (tek toplu sorgu). */
export async function loadTranslations(
  entityType: ContentEntityType,
  locale: string | undefined,
  entityIds: string[],
): Promise<Map<string, Record<string, string>>> {
  const out = new Map<string, Record<string, string>>();
  if (!locale || locale === 'en' || entityIds.length === 0) return out;
  try {
    const rows = await prisma.contentTranslation.findMany({
      where: { entityType, locale, entityId: { in: entityIds } },
      select: { entityId: true, field: true, value: true },
    });
    for (const r of rows) {
      const rec = out.get(r.entityId) ?? {};
      rec[r.field] = r.value;
      out.set(r.entityId, rec);
    }
  } catch (error) {
    // Çeviri katmanı içerik teslimini ASLA düşürmez — hata loglanır,
    // EN kaynak metin akmaya devam eder.
    logger.error('contentHydrate.load.error', { entityType, locale, error });
  }
  return out;
}

/**
 * Genel giydirici: `idOf` satırdan entity id'yi verir, `apply` çeviri
 * kaydını satıra işler (yalnız var olan alanlar — fallback EN'de kalır).
 * Satırlar YERİNDE değiştirilir ve aynı dizi döner (çağıran akış bozulmaz).
 */
export async function hydrateRows<T>(
  entityType: ContentEntityType,
  locale: string | undefined,
  rows: T[],
  idOf: (row: T) => string | null | undefined,
  apply: (row: T, tr: Record<string, string>) => void,
): Promise<T[]> {
  if (!locale || locale === 'en' || rows.length === 0) return rows;
  const ids = [...new Set(rows.map(idOf).filter((v): v is string => !!v))];
  const map = await loadTranslations(entityType, locale, ids);
  if (map.size === 0) return rows;
  for (const row of rows) {
    const id = idOf(row);
    if (!id) continue;
    const tr = map.get(id);
    if (tr) apply(row, tr);
  }
  return rows;
}

/**
 * CİNS AD — [K] yasasının TEK istisnası (Blok 166, DERSLER KARAR 57 d).
 *
 * Classic katalogdaki Standard klavyenin adı özel ad değil, cins addır
 * ("Keyboard"); iOS envanteri onu `formatItemName` ile "+9 Keyboard" diye
 * basıyordu. KARAR 57 d: eşya TR **klavye**; "Keyboard" yalnız dünya/çip/
 * çekmece/sekme adında, "Satoshi's Keyboard"da ve nadirlik sözlü özel eşya
 * adında kalır (Blok 128 ayrımı). Özel adlar (Spear of Dawn, RefineMaster…)
 * çevrilmez — harita yalnız itemCode'u sayılan cins adları taşır.
 *
 * DB'ye yazılmaz (ContentTranslation `name` satırı hydrate'te hâlâ uygulanmaz):
 * kod sabiti, dağıtımla gelir; göç ve seed yok.
 */
export const CINS_AD: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  KEYBOARD: { tr: 'Klavye' },
};

/** itemCode'un o dildeki cins adı; yoksa kaynak ad aynen. */
export function cinsAd(itemCode: string | null | undefined, name: string, locale: string | undefined): string {
  if (!itemCode || !locale) return name;
  const dil = locale.toLowerCase().split(/[-_]/)[0];
  return CINS_AD[itemCode]?.[dil] ?? name;
}

