/**
 * Sanal $ ↔ P1X (h.34 KARAR, Reader 2026-09-24; `HUKUMLER-KARAR-DOSYASI.md` §1)
 *
 *   · 100 P1X = 1 sanal $. Oyuncu yalnız "$" görür; defter P1X'te, tamsayı
 *     (`memoryCore.service.ts` › `p1xTamsayiOlmali`). Adı görünmez.
 *   · Hesap bağlanınca 10.000 $ başlangıç paketi (1.000.000 P1X).
 *   · Aktarım SERBEST: havuz kilidi yok ("serbest olsun"); paket MAIN'e iner.
 *   · Bağlama şartı durur: misafir paket almaz (para basmayı kapatan kesik).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat yok
 *   (`tools/nobet/sk_saf_kural_guard.py`).
 */

export const P1X_PER_DOLAR = 100

/** h.34: hesap bağlanınca verilen başlangıç paketi, sanal $. */
export const BASLANGIC_PAKETI_DOLAR = 10_000

/**
 * Sanal $ → P1X. P1X TAMSAYIDIR: kuruşun altı yuvarlanır (en yakın); negatif
 * ya da sonlu olmayan tutar hata — para uydurulmaz, sessizce de düşmez.
 */
export function dolardanP1x(usd: number): number {
  if (!Number.isFinite(usd) || usd < 0) throw new RangeError(`invalid usd amount: ${usd}`)
  return Math.round(usd * P1X_PER_DOLAR)
}

export function p1xtenDolar(p1x: number): number {
  return p1x / P1X_PER_DOLAR
}
