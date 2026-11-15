/**
 * Terminalin $ ↔ P1X dönüşümü — TEK YER (M1-D S1-a, 2026-09-27; not §3.3)
 *
 * Kurallar (`perps.rules`) sanal $ ile hesaplar; defter P1X tutar
 * (h.34: 100 P1X = 1 $ ⇒ 1 P1X = 1 cent). Oyuncu "P1X" görmez.
 *
 *   · BAKİYE hareketi (teminat düşümü, ödeme) TAMSAYI P1X'tir:
 *     teminat `sk-cekirdek/para.rules` › `dolardanP1x` (en yakın cent);
 *     kapanış ödemesi `kapanisOdemesiAsagiP1x` (cent'e AŞAĞI, KARAR 160 a).
 *     Negatif ya da sonlu olmayan tutar hata — para uydurulmaz.
 *   · POZİSYON sütunları (`ActiveMission` Dec(36,6)) alt-cent taşıyabilir:
 *     `pozisyonP1x` 6 ondalığa keser, dize döner (Prisma Decimal'e kayıpsız).
 *   · İstemciye giden her $ tutarı cent'e yuvarlanır (`istemciDolari`).
 *
 * ⚠ SAF: `prisma`/`express` yok, saat yok.
 */
import { P1X_PER_DOLAR, dolardanP1x, p1xtenDolar } from '../sk-cekirdek/para.rules'

export { P1X_PER_DOLAR }

/** Bakiye hareketi: sanal $ → tamsayı P1X. */
export const usdToP1x = dolardanP1x

/**
 * Kayan nokta payı (P1X): `usd × 100` tam cent olan bir tutarı (ör. 0,29 $ →
 * 28,999999999999996) bir cent aşağı düşürmesin diye `Math.floor`dan önce
 * eklenir. Değer pozisyon sütunlarının çözünürlüğüdür (Dec(36,6), 1e-6 P1X;
 * `pozisyonP1x`): defterin zaten göremediği bir kesir oyuncuya yazılmaz.
 * 1e7 $'a kadar `usd × 100`ün kayan nokta hatası bu payın altında kalır.
 */
export const ODEME_KAYAN_NOKTA_PAYI_P1X = 1e-6

/**
 * SK Terminal kapanış ÖDEMESİ: sanal $ → tamsayı P1X, cent'e AŞAĞI
 * (DERSLER KARAR 160 (a); emsal KARAR 25 (a)(1): yuvarlama oyuncu aleyhine,
 * işlem başına < 1 cent, kayıtta görünür). Alt-cent ücret ve zarar oyuncunun
 * lehine kaybolmaz: $1 LONG'da 99,595 cent → 99 (en yakına 100 olurdu).
 * Genel `usdToP1x` (en yakın) DEĞİŞMEZ; teminat düşümü ve öteki para yolları
 * onu kullanır. Negatif / sonlu olmayan tutar `dolardanP1x` gibi RangeError.
 */
export function kapanisOdemesiAsagiP1x(usd: number): number {
  if (!Number.isFinite(usd) || usd < 0) throw new RangeError(`invalid usd amount: ${usd}`)
  return Math.floor(usd * P1X_PER_DOLAR + ODEME_KAYAN_NOKTA_PAYI_P1X)
}

/** Defter → sanal $. */
export const p1xToUsd = p1xtenDolar

/** Pozisyon sütunu: sanal $ → P1X, 6 ondalık (Dec(36,6)), dize. */
export function pozisyonP1x(usd: number): string {
  if (!Number.isFinite(usd)) throw new RangeError(`invalid usd amount: ${usd}`)
  return (usd * P1X_PER_DOLAR).toFixed(6)
}

/** Decimal / dize / sayı → sayı. `null`/`undefined` → null (uydurma 0 yok). */
export function sayi(x: { toString(): string } | number | string | null | undefined): number | null {
  if (x == null) return null
  const n = typeof x === 'number' ? x : Number(x.toString())
  return Number.isFinite(n) ? n : null
}

/** İstemciye giden $ tutarı: cent'e yuvarlanır. */
export function istemciDolari(usd: number): number {
  return Math.round(usd * 100) / 100
}
