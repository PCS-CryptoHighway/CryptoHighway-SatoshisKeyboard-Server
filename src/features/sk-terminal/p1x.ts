/**
 * Terminalin $ ↔ P1X dönüşümü — TEK YER (M1-D S1-a, 2026-09-27; not §3.3)
 *
 * Kurallar (`perps.rules`) sanal $ ile hesaplar; defter P1X tutar
 * (h.34: 100 P1X = 1 $ ⇒ 1 P1X = 1 cent). Oyuncu "P1X" görmez.
 *
 *   · BAKİYE hareketi (teminat düşümü, ödeme) TAMSAYI P1X'tir:
 *     `sk-cekirdek/para.rules` › `dolardanP1x` (en yakın cent; negatif ya da
 *     sonlu olmayan tutar hata — para uydurulmaz).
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
