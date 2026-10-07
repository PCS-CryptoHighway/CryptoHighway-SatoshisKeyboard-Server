/**
 * keyboard — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/keyboard.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { kaldiracMetni, type SayiDili } from '../sk-cekirdek/sayi.rules'

// The keyboard ladder from the design doc. Leverage is equipment: the equipped keyboard fixes it.
// Each + adds 0.1x. At the end of a band no + is pressed; the keyboard transforms into the next tier,
// the transformation adds no leverage and the counter resets (Ancient +1 is 10.1x).

export type Tier = 'standard' | 'paragon' | 'ancient' | 'legendary' | 'ancient-legendary' | 'primal' | 'pal'

export type TierBand = { id: Tier; name: string; from: number; to: number; levels: number }

export const TIERS: readonly TierBand[] = [
  { id: 'standard', name: 'Standard', from: 1, to: 2, levels: 10 },
  { id: 'paragon', name: 'Paragon', from: 2, to: 10, levels: 80 },
  { id: 'ancient', name: 'Ancient', from: 10, to: 25, levels: 150 },
  { id: 'legendary', name: 'Legendary', from: 25, to: 50, levels: 250 },
  { id: 'ancient-legendary', name: 'Ancient Legendary', from: 50, to: 125, levels: 750 },
  { id: 'primal', name: 'Primal', from: 125, to: 250, levels: 1_250 },
  { id: 'pal', name: 'Primal Ancient Legendary', from: 250, to: 250, levels: 0 },
]

export const TIER_BY_ID = Object.fromEntries(TIERS.map((t) => [t.id, t])) as Record<Tier, TierBand>

// 1x to 250x in 0.1x steps.
export const TOTAL_LEVELS = TIERS.reduce((n, t) => n + t.levels, 0)

// Every level and transformation from the Paragon transformation to the PAL transformation costs KEYS.
export const KEYS_STEPS = TIERS.filter((t) => t.id !== 'standard').reduce((n, t) => n + t.levels, 0) + (TIERS.length - 1)

export function leverageOf(tier: Tier, plus: number): number {
  return Math.round((TIER_BY_ID[tier].from + 0.1 * plus) * 10) / 10
}

export function tierName(tier: Tier): string {
  return TIER_BY_ID[tier].name
}

// No abbreviations on screen.
export function keyboardName(tier: Tier, plus: number): string {
  return tier === 'pal' ? "Satoshi's Keyboard Primal Ancient Legendary" : `Satoshi's Keyboard ${tierName(tier)} +${plus}`
}

// The one Satoshi's Keyboard carries no suffix at all.
export function displayName(kb: { tier: Tier; plus: number; legend?: boolean }): string {
  return kb.legend ? "Satoshi's Keyboard" : keyboardName(kb.tier, kb.plus)
}

export function nextTier(tier: Tier): Tier | null {
  const i = TIERS.findIndex((t) => t.id === tier)
  return i >= 0 && i < TIERS.length - 1 ? TIERS[i + 1].id : null
}

export type Mode = 'play' | 'craft'

// One battery is one position. Play: leverage × 1 gold. Craft: leverage × 1 gold + leverage × 1 H2O.
export function batteryCost(mode: Mode, leverage: number): { gold: number; h2o: number } {
  return { gold: leverage, h2o: mode === 'craft' ? leverage : 0 }
}

// KARAR 62 (2026-10-03): leverage follows the player's language — EN `1.0x`, TR `1,0x`.
// The prototype's `toFixed(1)` + `x` is kept as the EN output; the one formatter is sk-cekirdek.
export function fmtLeverage(x: number, dil: SayiDili): string {
  return kaldiracMetni(x, dil, 1)
}
