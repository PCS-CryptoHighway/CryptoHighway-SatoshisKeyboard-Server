/**
 * forge — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/forge.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * Tek istisna (M2 · S2-b, 2026-09-28): `capProblem`in oyuncuya giden iki
 * cümlesi mekaniğin adına uyduruldu — T18 (Reader 2026-09-07, mühürlü)
 * "Onun ismi Quantum Reforge": "to forge." → "to reforge.", "Forge the
 * Master first" → "Reforge the Master first". Kural ve sayılar aynı. TR eşi
 * ve engel kodları `sk-forge/engel.rules.ts`te.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { KEY_PER_KEYS } from '../sk-cekirdek/sk.config'
import { TIERS, TIER_BY_ID, tierName, type Tier } from './keyboard.rules'

// Forge: gold + virtual $ + the same item (or a Copy Scroll) + a Boost Scroll = 100% success.
// Without a Boost Scroll the chance drops. On failure the item never burns; only materials and costs go.
// Standard's 10 levels need no KEYS. From the Paragon transformation on, every step also costs KEYS,
// each step a fixed ratio more than the one before.

export type ForgeItemKind = 'keyboard' | 'master'
export type Forgeable = { tier: Tier; plus: number }

export type ForgeStep =
  | { type: 'level'; from: Forgeable; to: Forgeable; index: number }
  | { type: 'transform'; from: Forgeable; to: Forgeable; index: number }
  | { type: 'max' }

export type ForgeParams = {
  keysFirst: number
  keysRatio: number
  goldBase: number
  usdBase: number
  growth: number
  chanceBps: Record<Tier, number>
  transformChanceBps: number
}

export const STANDARD_STEPS = TIER_BY_ID.standard.levels

const tierIndex = (tier: Tier) => TIERS.findIndex((t) => t.id === tier)

// Levels gained since Standard +0. A transformation keeps the level: Standard +10 and Paragon +0 are both 10.
export function globalLevel(item: Forgeable): number {
  let n = 0
  for (const t of TIERS) {
    if (t.id === item.tier) return n + item.plus
    n += t.levels
  }
  return n
}

// Steps already taken: every level plus every transformation.
export function stepsTaken(item: Forgeable): number {
  return globalLevel(item) + tierIndex(item.tier)
}

export const TOTAL_STEPS = stepsTaken({ tier: 'pal', plus: 0 })

export function nextStep(item: Forgeable): ForgeStep {
  if (item.tier === 'pal') return { type: 'max' }
  const index = stepsTaken(item)
  if (item.plus < TIER_BY_ID[item.tier].levels) return { type: 'level', from: item, to: { tier: item.tier, plus: item.plus + 1 }, index }
  return { type: 'transform', from: item, to: { tier: TIERS[tierIndex(item.tier) + 1].id, plus: 0 }, index }
}

// Sum of the KEYS curve over every KEYS step, as a multiple of the first step.
function keysCurveMultiple(ratio: number): number {
  const n = TOTAL_STEPS - STANDARD_STEPS
  return (Math.pow(ratio, n) - 1) / (ratio - 1)
}

// First-step KEYS so that keyboard plus Master (two full curves) take targetDays at dailyKeys.
export function calibrateKeysFirst(targetDays: number, dailyKeys: number, ratio: number): number {
  return (targetDays * dailyKeys) / (2 * keysCurveMultiple(ratio))
}

export type StepCost = { gold: number; usd: number; key: number }

export function stepCost(step: ForgeStep, p: ForgeParams): StepCost {
  if (step.type === 'max') return { gold: 0, usd: 0, key: 0 }
  const keys = step.index >= STANDARD_STEPS ? p.keysFirst * Math.pow(p.keysRatio, step.index - STANDARD_STEPS) : 0
  return {
    gold: Math.round(p.goldBase * Math.pow(p.growth, step.index)),
    usd: Math.round(p.usdBase * Math.pow(p.growth, step.index)),
    key: Math.round(keys * KEY_PER_KEYS),
  }
}

// Success chance in basis points. A Boost Scroll makes it certain.
export function chanceBps(step: ForgeStep, p: ForgeParams, boost: boolean): number {
  if (step.type === 'max') return 0
  if (boost) return 10_000
  return step.type === 'transform' ? p.transformChanceBps : p.chanceBps[step.from.tier]
}

// Quantum Reforge Master: no item levels above the Master's level, and no tier above the Master's tier.
export function capProblem(kind: ForgeItemKind, step: ForgeStep, master: Forgeable | null): string | null {
  if (kind === 'master' || step.type === 'max') return null
  if (!master) return 'You need a Quantum Reforge Master to reforge.'
  if (step.type === 'level' && globalLevel(step.to) > globalLevel(master)) {
    return `Your Master is at level ${globalLevel(master)}. Reforge the Master first: no item goes above its level, so strike the Master, then the item.`
  }
  if (step.type === 'transform' && tierIndex(master.tier) < tierIndex(step.to.tier)) {
    return `A ${tierName(step.to.tier)} keyboard needs a ${tierName(step.to.tier)} Master first.`
  }
  return null
}

// KEYS to take one item from the Paragon transformation to Primal Ancient Legendary.
export function keysForFullCurve(p: ForgeParams): number {
  return p.keysFirst * keysCurveMultiple(p.keysRatio)
}
