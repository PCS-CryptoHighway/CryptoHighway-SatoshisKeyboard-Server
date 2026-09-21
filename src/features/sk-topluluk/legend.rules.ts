/**
 * legend — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/legend.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { createRng } from '../sk-cekirdek/rng.rules'
import { DAY_MS, utcMidnight } from './competition.rules'

// The one Satoshi's Keyboard: any Primal Ancient Legendary plus 21,000,000 key (0.21 KEYS) takes it.
export const LEGEND_PRICE_KEY = 21_000_000
// The keeper's daily shield: 1 KEYS, taken from that day's Craft reward before it is sent.
export const PROTECTION_KEY = 100_000_000

export type KeeperRecord = {
  no: number
  handle: string
  since: number
  until: number | null
  how: string
  palSerial: number
  you: boolean
}

// The shield is paid only out of a Craft reward; KEYS bought on the market can't buy it.
export function protectionFor(craftRewardKey: number): { protected: boolean; feeKey: number } {
  if (craftRewardKey <= 0) return { protected: false, feeKey: 0 }
  return { protected: true, feeKey: Math.min(PROTECTION_KEY, craftRewardKey) }
}

export function daysHeld(r: Pick<KeeperRecord, 'since' | 'until'>, now: number): number {
  return Math.max(0, Math.floor(((r.until ?? now) - r.since) / DAY_MS))
}
