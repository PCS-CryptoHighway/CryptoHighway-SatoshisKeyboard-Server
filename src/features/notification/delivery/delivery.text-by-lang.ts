/**
 * X309 · ZİL DİLİ (2026-11-16) — DERSLER KARAR 166 · `X309-MIMARI-NOTU-2026-11-16.md` § 3.
 *
 * 🔴 NEDEN VAR: zil satırının metni yazım anında TEK dilde donuyordu: cihaz
 * varsa cihazın dili, yoksa Classic / Pro / SK'de sabit TR, Train'de sabit EN.
 * İzinsiz oyuncu, web oyuncusu ve herkesin ilk (karşılama) satırı yanlış
 * dilde kalıyordu. Yazım anında dil çoğu zaman bilinmez; OKUMA anında istekte
 * yazılıdır (`Accept-Language` → `req.locale`, `resolveLocale.ts`).
 *
 * KURALLAR
 *  · K1 · her yeni zil satırı `textByLang = { en: {title, body}, tr: {title, body} }`
 *    taşır; tek dilli override'lı satırda alan YAZILMAZ (override bir dildir).
 *  · K2 · oyuncu listesi: `textByLang[dil]` → `textByLang.en` → saklı `title / body`.
 *    Alanı boş eski satır aynen döner. Admin görünümü ham kalır (bu dosyayı çağırmaz).
 *  · K3 · `title · body · locale` sütunları: cihaz varsa cihazın dili (push metni);
 *    cihaz yoksa en-US + Etc/UTC (`CIHAZSIZ_YEREL` · `CIHAZSIZ_SAAT_DILIMI`).
 *  · K4 · sunucu kullanıcı dili saklamaz; dil yalnız istekten gelir.
 *
 * ⚠ SAF DOSYA — Prisma / Redis yok; testi bağlantı istemez.
 */

export type ZilDili = 'en' | 'tr';

/** Zilin taşıdığı diller (`resolveLocale` sözleşmesi: `tr*` → tr, gerisi en). */
export const ZIL_DILLERI: readonly ZilDili[] = ['en', 'tr'];

/** Şablon varyant yereli (47 şablonun hepsi `tr-TR` + `en-US`, `src/seed/notification-templates.data.ts`). */
export const ZIL_YERELI: Readonly<Record<ZilDili, string>> = { en: 'en-US', tr: 'tr-TR' };

/** K3 · cihazsız satırın saklı dili ve saat dilimi (bilinmeyen dil EN'e düşer; uydurma yok). */
export const CIHAZSIZ_YEREL = 'en-US';
export const CIHAZSIZ_SAAT_DILIMI = 'Etc/UTC';

export interface ZilMetni {
  title: string;
  body: string;
}
export type ZilMetinleri = Record<ZilDili, ZilMetni>;

const doluDize = (x: unknown): x is string => typeof x === 'string' && x.length > 0;

/**
 * K1 · iki dili kurar: `metin(yerel)` her dil için o dilin başlık + gövdesini
 * verir (şablondan çözülmüş ve doldurulmuş). Bir dil eksik ya da boşsa alan
 * hiç yazılmaz (`undefined`) — yarım alan, okuyanı yanlış dile düşürür.
 */
export function zilMetinleriKur(
  metin: (yerel: string) => { title?: string | null; body?: string | null } | null | undefined,
): ZilMetinleri | undefined {
  const cikti = {} as ZilMetinleri;
  for (const dil of ZIL_DILLERI) {
    const m = metin(ZIL_YERELI[dil]);
    if (!m || !doluDize(m.title) || !doluDize(m.body)) return undefined;
    cikti[dil] = { title: m.title, body: m.body };
  }
  return cikti;
}

/** DB'den gelen ham alanı okur; biçimi bozuk dil yok sayılır. */
export function zilMetinleriOku(deger: unknown): Partial<ZilMetinleri> {
  if (!deger || typeof deger !== 'object' || Array.isArray(deger)) return {};
  const ham = deger as Record<string, unknown>;
  const cikti: Partial<ZilMetinleri> = {};
  for (const dil of ZIL_DILLERI) {
    const m = ham[dil] as { title?: unknown; body?: unknown } | null | undefined;
    if (m && typeof m === 'object' && doluDize(m.title) && doluDize(m.body)) {
      cikti[dil] = { title: m.title, body: m.body };
    }
  }
  return cikti;
}

/** K2 · okuyanın dilindeki metin: `textByLang[dil]` → `textByLang.en` → saklı `title / body`. */
export function zilMetniSec(
  satir: { title: string; body: string; textByLang?: unknown },
  dil: ZilDili,
): ZilMetni {
  const t = zilMetinleriOku(satir.textByLang);
  return t[dil] ?? t.en ?? { title: satir.title, body: satir.body };
}
