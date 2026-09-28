/**
 * HEDİYE — saf kural (M3-E, 2026-09-28, dal `sk-m3-buyume`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * M3-MIMARI-NOTU §5.9 · §9 D10: hediye YALNIZ EŞYA, YALNIZ ARKADAŞA (`Friend`,
 * CH `GiftService` doktrini), alınmazsa 7 gün sonra gönderene döner.
 *
 *  · Para hediye edilemez: gold (CH `gift.service.ts` kısıt 3 — para hediyesi
 *    iki hesabın bakiyesini birleştirir, günlük sınırları anlamsız kılar).
 *    P1X ve KEYS eşya değildir, bu yoldan geçemez.
 *  · H2O KAPALI: not "H2O hediyesi günlük tavanla" diyor; H2O eşyası (M2
 *    S2-a, `Item 'H2O'`) ve tavanın KAYNAKLI sayısı bugün yok. Kaynaksız sayı
 *    uydurulmaz → H2O hediyesi `GIFT_H2O_CLOSED` ile kapalı doğar (DURUM açık
 *    madde). Hazır olmayan şey sunulmaz (KARAR 16 · not §9 D2 dayanağı:
 *    `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/4. Installing The Current AI Awareness Cycle/Website Engine Optimizations/WEO/Robots & Sitemap/02-ALTYAZI-ASR-SES.vtt`
 *    [00:03:27–00:03:55]).
 *  · 7 gün: KARAR D10 (prototipin 72 saati "(demo)" etiketliydi, girmez).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ.
 */

import { giftCode } from '../sk-ilerleme/growth.rules'
import { DAY_MS } from '../sk-topluluk/competition.rules'

/** Alınmayan hediyenin gönderene döndüğü süre — KARAR D10. */
export const HEDIYE_IADE_MS = 7 * DAY_MS

/** Para birimleri — eşya değildir, hediye edilemez. */
export const PARA_KODLARI: ReadonlySet<string> = new Set(['GOLD'])

/** Tavanı kaynaklanana dek kapalı eşya. */
export const H2O_KODU = 'H2O'

/** Tek hediyede en çok adet — `UserItem.quantity` Int sınırının altında kalır. */
export const HEDIYE_EN_COK_ADET = 1_000_000

export type HediyeRedNedeni = 'GIFT_CURRENCY' | 'GIFT_H2O_CLOSED' | 'GIFT_BAD_QUANTITY' | null

/** Gönderimden önce saf denetim; `null` = kural açısından geçer. */
export function hediyeKurali(itemCode: string, adet: number): HediyeRedNedeni {
  if (!Number.isInteger(adet) || adet < 1 || adet > HEDIYE_EN_COK_ADET) return 'GIFT_BAD_QUANTITY'
  if (PARA_KODLARI.has(itemCode)) return 'GIFT_CURRENCY'
  if (itemCode === H2O_KODU) return 'GIFT_H2O_CLOSED'
  return null
}

export const hediyeSonu = (gonderimMs: number): number => gonderimMs + HEDIYE_IADE_MS

/** Süresi doldu mu — `now` dahil (tam sınırda alınamaz, döner). */
export const suresiDolduMu = (expiresAtMs: number, nowMs: number): boolean => nowMs >= expiresAtMs

/** 16 haneli hediye kodu; tohum çağırandan (kimlikler + an + rastgele). */
export const hediyeKodu = (tohum: string): string => giftCode(tohum)

const KOD_DESENI = /^[1-9A-HJ-NP-Za-km-z]{16}$/
export const hediyeKoduGecerli = (kod: string): boolean => KOD_DESENI.test(kod)
