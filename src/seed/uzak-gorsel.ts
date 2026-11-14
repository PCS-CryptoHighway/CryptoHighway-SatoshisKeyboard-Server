/**
 * X204 (2026-11-14) · üçüncü taraf / yer tutucu görsel adresi kuralı — tek yer.
 *
 * Kaynak: `X202-UZAK-GORSEL-ENVANTERI-2026-11-13.md` — seed 6 eşyaya flaticon CDN görseli, JSON seed'ler placehold.co yer
 * tutucusu yazıyordu (dev DB: Item 20 · StoreItem 26 · Game 5); lisans / atıf kaydı yok. Kural zaten kodda:
 * `coin-esyalari.seed.ts:16` «uydurma CDN adresi yazılmaz» (plan §0.3 her şey gerçek). Görsel alanı BOŞ dize olur; istemci
 * `itemCode`dan kendi yerel ikonunu çizer (iOS `ItemIcon`, RN X204), bilinmeyen kodda dürüst yerel varsayılan.
 *
 * Kullananlar: `tests/seed/x204-uzak-gorsel.test.ts` (seed kaynaklarında adres kalmadı) ·
 * `scripts/x204-uzak-gorsel-temizle.ts` (dev DB'deki var olan satırlar; KURU=1 varsayılan).
 */
export const UZAK_GORSEL_DESENI = /https?:\/\/(?:cdn-icons-png\.flaticon\.com|(?:www\.)?flaticon\.com|placehold\.co|via\.placeholder\.com)\//i;

/** Görsel alanı temizlenecek mi: üçüncü taraf ikon CDN'i ya da yer tutucu servis. Gerçek (Firebase vb.) adrese dokunulmaz. */
export const uzakGorselMi = (deger: string | null | undefined): boolean => typeof deger === 'string' && UZAK_GORSEL_DESENI.test(deger);

export type GorselSatiri = { tablo: 'Item' | 'StoreItem' | 'Game'; id: string; ad: string; alan: 'imageUrl' | 'icon'; deger: string | null };

/** Onarım planı (saf): yalnız kurala uyan satırlar, değer → boş dize. */
export function temizlikPlani(satirlar: readonly GorselSatiri[]): Array<GorselSatiri & { yeni: '' }> {
  return satirlar.filter((s) => uzakGorselMi(s.deger)).map((s) => ({ ...s, yeni: '' as const }));
}
