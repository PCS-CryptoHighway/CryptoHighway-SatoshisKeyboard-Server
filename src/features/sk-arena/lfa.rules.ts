/**
 * lfa — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/lfa.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { createRng } from '../sk-cekirdek/rng.rules'
import type { Rarity } from '../sk-klavye/cosmetics.rules'
import { seedHash, unitHash } from '../sk-cekirdek/hash.rules'
import type { Tier } from '../sk-klavye/keyboard.rules'

// Laser Focus Again, a Play module in two parts. Reflex: laser targets light up on the keycaps and must be
// pressed before they fade; hits in a row keep the combo window open and stretch it. Focus: a timed session
// locked onto one coin. The better the combo, the higher the drop chance: gold and LFA items fall.
// Item powers work only inside LFA. Every number here is a demo value.

export type LfaMode = 'reflex' | 'focus'

export const REFLEX = {
  runMs: 45_000,
  lifeStartMs: 1_500,
  lifeEndMs: 700,
  gapMs: 150,
  windowStartMs: 1_700,
  windowStepMs: 40,
  windowMaxMs: 2_800,
  // A target that fades unhit takes this much off the combo window.
  missPenaltyMs: 450,
  comboCap: 40,
  // Drops are rolled at every tenth combo, at most four times a run, so a perfect hand (or a script) can't farm without end.
  dropEvery: 10,
  maxRolls: 4,
} as const

export const FOCUS = {
  stake: 1_000,
  durationsMs: [60_000, 180_000, 300_000],
  winPoints: 250,
  pnlPointsPerPct: 1_000,
} as const

export const TARGET_CODES: readonly string[] = [...'QWERTYUIOPASDFGHJKLZXCVBNM'].map((c) => `Key${c}`)

export function targetCode(seed: number, index: number, avoid: readonly string[]): string {
  for (let i = 0; i < 8; i++) {
    const code = TARGET_CODES[Math.floor(unitHash(seed, index * 13 + i) * TARGET_CODES.length)]!
    if (!avoid.includes(code)) return code
  }
  return TARGET_CODES.find((c) => !avoid.includes(c)) ?? TARGET_CODES[0]!
}

// Targets burn shorter as the run goes on.
export function targetLifeMs(elapsedMs: number, bonusPct = 0): number {
  const t = Math.min(1, Math.max(0, elapsedMs / REFLEX.runMs))
  return (REFLEX.lifeStartMs + (REFLEX.lifeEndMs - REFLEX.lifeStartMs) * t) * (1 + bonusPct / 100)
}

// One target at a time, then two, then three.
export function maxTargetsAt(elapsedMs: number): number {
  return elapsedMs < REFLEX.runMs / 3 ? 1 : elapsedMs < (2 * REFLEX.runMs) / 3 ? 2 : 3
}

export function comboMultiplier(combo: number): number {
  return 1 + Math.min(Math.max(0, combo), REFLEX.comboCap) * 0.1
}

// Every hit in a row stretches the window a little.
export function comboWindowMs(combo: number, bonusMs = 0): number {
  return Math.min(REFLEX.windowMaxMs, REFLEX.windowStartMs + Math.max(0, combo) * REFLEX.windowStepMs) + bonusMs
}

// A hit the moment a target lights scores half again as much as one at the last instant.
export function hitPoints(combo: number, reactionMs: number, lifeMs: number, bonusPct = 0): number {
  const speed = 1 + 0.5 * Math.max(0, 1 - reactionMs / lifeMs)
  return Math.round(100 * comboMultiplier(combo) * speed * (1 + bonusPct / 100))
}

export function dropChance(combo: number, bonusPct = 0): number {
  return Math.min(0.75, (0.1 + 0.01 * Math.min(Math.max(0, combo), 50)) * (1 + bonusPct / 100))
}

export const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'relic']
const LOW_WEIGHTS = [7_000, 2_200, 700, 100]
const HIGH_WEIGHTS = [4_000, 3_300, 2_000, 700]

// Out of 10,000: a better combo shifts the odds toward rarer items.
export function rarityWeights(combo: number): number[] {
  const t = Math.min(1, Math.max(0, combo / REFLEX.comboCap))
  return LOW_WEIGHTS.map((w, i) => Math.round(w + (HIGH_WEIGHTS[i]! - w) * t))
}

export function pickRarity(combo: number, u: number): Rarity {
  const weights = rarityWeights(combo)
  let x = u * weights.reduce((n, w) => n + w, 0)
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i]!
    if (x < 0) return RARITIES[i]!
  }
  return 'common'
}

export type LfaBaseId = 'lens' | 'diode' | 'sigil' | 'heatsink' | 'scope'
export type LfaActiveId = 'slow-glow' | 'overcharge' | 'lucky-strike' | 'cool-head' | 'lock-on'
export type Unit = '%' | 'ms'

export type LfaBase = {
  id: LfaBaseId
  name: string
  mode: LfaMode | 'both'
  passive: { label: string; unit: Unit; min: number; max: number }
  active: { id: LfaActiveId; name: string; describe: string; durationMs: number }
}

export const LFA_BASES: readonly LfaBase[] = [
  { id: 'lens', name: 'Focus Lens', mode: 'reflex', passive: { label: 'targets burn longer', unit: '%', min: 4, max: 8 }, active: { id: 'slow-glow', name: 'Slow Glow', describe: 'For 6 seconds new targets burn twice as long.', durationMs: 6_000 } },
  { id: 'diode', name: 'Laser Diode', mode: 'reflex', passive: { label: 'combo window', unit: 'ms', min: 60, max: 120 }, active: { id: 'overcharge', name: 'Overcharge', describe: 'The next 8 hits add 2 to the combo.', durationMs: 0 } },
  { id: 'sigil', name: 'Keycap Sigil', mode: 'both', passive: { label: 'drop chance', unit: '%', min: 5, max: 10 }, active: { id: 'lucky-strike', name: 'Lucky Strike', describe: 'The next drop roll has double the chance.', durationMs: 0 } },
  { id: 'heatsink', name: 'Heat Sink', mode: 'reflex', passive: { label: 'slower combo drain', unit: '%', min: 5, max: 10 }, active: { id: 'cool-head', name: 'Cool Head', describe: 'The next broken combo is saved.', durationMs: 0 } },
  { id: 'scope', name: 'Steady Scope', mode: 'focus', passive: { label: 'a losing close this small keeps the focus combo', unit: '%', min: 0.5, max: 1 }, active: { id: 'lock-on', name: 'Lock-on', describe: 'For 30 seconds profitable closes add 2 to the combo.', durationMs: 30_000 } },
]

export const LFA_BASE_BY_ID = Object.fromEntries(LFA_BASES.map((b) => [b.id, b])) as Record<LfaBaseId, LfaBase>

export type LfaAffixId = 'gold' | 'points' | 'drop' | 'window'

export const LFA_AFFIXES: Record<LfaAffixId, { label: string; unit: Unit; min: number; max: number }> = {
  gold: { label: 'run gold', unit: '%', min: 5, max: 15 },
  points: { label: 'points', unit: '%', min: 3, max: 8 },
  drop: { label: 'drop chance', unit: '%', min: 3, max: 8 },
  window: { label: 'combo window', unit: 'ms', min: 30, max: 80 },
}

export const AFFIX_IDS = Object.keys(LFA_AFFIXES) as LfaAffixId[]

export const RARITY_POWER: Record<Rarity, number> = { common: 1, rare: 1.25, epic: 1.5, relic: 2 }
export const LFA_MAX_PLUS = 10

export type LfaItemStats = { baseId: LfaBaseId; rarity: Rarity; plus: number; roll: number; affix: LfaAffixId; affixRoll: number }

const tidy = (v: number, unit: Unit) => (unit === 'ms' ? Math.round(v) : Math.round(v * 100) / 100)

// Each + adds 4% to both powers.
export function passiveValue(item: LfaItemStats): number {
  const p = LFA_BASE_BY_ID[item.baseId].passive
  return tidy((p.min + (p.max - p.min) * item.roll) * RARITY_POWER[item.rarity] * (1 + 0.04 * item.plus), p.unit)
}

export function affixValue(item: Pick<LfaItemStats, 'affix' | 'affixRoll' | 'plus'>): number {
  const a = LFA_AFFIXES[item.affix]
  return tidy((a.min + (a.max - a.min) * item.affixRoll) * (1 + 0.04 * item.plus), a.unit)
}

const PLUS_CHANCE_BPS = [9_000, 8_500, 8_000, 7_000, 6_000, 5_000, 4_200, 3_500, 2_800, 2_200]

export function plusChanceBps(plus: number): number {
  return plus >= LFA_MAX_PLUS ? 0 : PLUS_CHANCE_BPS[Math.max(0, plus)]!
}

export function plusCostGold(plus: number): number {
  return Math.round(15 * 1.5 ** plus)
}

export function reforgeCostGold(rarity: Rarity): number {
  return Math.round(25 * RARITY_POWER[rarity])
}

// Reforge: two dice rolls pick the secondary power and where it lands in its range.
export function reforgeAffix(affixBps: number, rollBps: number): { affix: LfaAffixId; affixRoll: number } {
  return { affix: AFFIX_IDS[Math.floor((affixBps / 10_000) * AFFIX_IDS.length)]!, affixRoll: rollBps / 9_999 }
}

export type LfaEffects = { lifePct: number; windowMs: number; dropPct: number; drainPct: number; pointsPct: number; goldPct: number; keepLossPct: number }

export function loadoutEffects(items: readonly LfaItemStats[]): LfaEffects {
  const e: LfaEffects = { lifePct: 0, windowMs: 0, dropPct: 0, drainPct: 0, pointsPct: 0, goldPct: 0, keepLossPct: 0 }
  for (const it of items) {
    const v = passiveValue(it)
    if (it.baseId === 'lens') e.lifePct += v
    else if (it.baseId === 'diode') e.windowMs += v
    else if (it.baseId === 'sigil') e.dropPct += v
    else if (it.baseId === 'heatsink') e.drainPct += v
    else e.keepLossPct = Math.max(e.keepLossPct, v)
    const a = affixValue(it)
    if (it.affix === 'gold') e.goldPct += a
    else if (it.affix === 'points') e.pointsPct += a
    else if (it.affix === 'drop') e.dropPct += a
    else e.windowMs += a
  }
  e.drainPct = Math.min(60, e.drainPct)
  return e
}

export type LfaDrop =
  | { kind: 'none'; chance: number }
  | { kind: 'gold'; gold: number; chance: number }
  | ({ kind: 'item'; chance: number } & Omit<LfaItemStats, 'plus'>)

// The same run, roll and combo always give the same drop. force: a guaranteed item (the first LFA drop) or the presenter's relic.
export function rollDrop(args: { seed: string; runId: string; index: number; combo: number; bonusPct: number; force?: 'item' | 'relic' | null }): LfaDrop {
  const s = seedHash(`${args.seed}:lfa-drop:${args.runId}:${args.index}`)
  const u = (i: number) => unitHash(s, i)
  const chance = dropChance(args.combo, args.bonusPct)
  if (!args.force && u(1) >= chance) return { kind: 'none', chance }
  if (!args.force && u(2) < 0.45) return { kind: 'gold', gold: Math.round(3 + 9 * Math.min(1, args.combo / REFLEX.comboCap) + u(3) * 3), chance }
  return {
    kind: 'item',
    chance: args.force ? 1 : chance,
    baseId: LFA_BASES[Math.floor(u(4) * LFA_BASES.length)]!.id,
    rarity: args.force === 'relic' ? 'relic' : pickRarity(args.combo, u(5)),
    roll: u(6),
    affix: AFFIX_IDS[Math.floor(u(7) * AFFIX_IDS.length)]!,
    affixRoll: u(8),
  }
}

// A focus combo of n rolls like a reflex combo of 5n.
export function focusDropCombo(focusCombo: number): number {
  return focusCombo * 5
}

export type LfaGrade = 'S' | 'A' | 'B' | 'C'

export const GRADE_GOLD: Record<LfaGrade, number> = { S: 20, A: 10, B: 5, C: 2 }

export function gradeOf(quality: number): LfaGrade {
  return quality >= 0.85 ? 'S' : quality >= 0.7 ? 'A' : quality >= 0.5 ? 'B' : 'C'
}

// Combo quality: half the best combo, three tenths accuracy, a fifth speed.
export function reflexQuality(r: { maxCombo: number; hits: number; misses: number; wrong: number; avgReactionRatio: number }): number {
  const attempts = r.hits + r.misses + r.wrong
  const accuracy = attempts > 0 ? r.hits / attempts : 0
  const speed = r.hits > 0 ? Math.max(0, Math.min(1, 1 - r.avgReactionRatio)) : 0
  return 0.5 * Math.min(1, r.maxCombo / REFLEX.comboCap) + 0.3 * accuracy + 0.2 * speed
}

export function focusQuality(r: { maxCombo: number; wins: number; trades: number; pnlPct: number }): number {
  const winRate = r.trades > 0 ? r.wins / r.trades : 0
  return 0.5 * Math.min(1, r.maxCombo / 6) + 0.3 * winRate + 0.2 * Math.max(0, Math.min(1, r.pnlPct / 2))
}

export function runGold(grade: LfaGrade, goldPct: number): number {
  return Math.round(GRADE_GOLD[grade] * (1 + goldPct / 100) * 10) / 10
}

export type FocusCloseResult = { win: boolean; broke: boolean; comboAfter: number; points: number }

// A profitable close grows the focus combo; a loss breaks it unless the Steady Scope's margin covers it.
export function focusClose(args: { combo: number; pnlNet: number; balanceBefore: number; keepLossPct: number; lockOn: boolean; pointsPct: number }): FocusCloseResult {
  if (args.pnlNet > 0) {
    const comboAfter = args.combo + (args.lockOn ? 2 : 1)
    return { win: true, broke: false, comboAfter, points: Math.round(FOCUS.winPoints * comboMultiplier(comboAfter) * (1 + args.pointsPct / 100)) }
  }
  const lossPct = (-args.pnlNet / Math.max(1, args.balanceBefore)) * 100
  const kept = args.keepLossPct > 0 && lossPct <= args.keepLossPct
  return { win: false, broke: !kept, comboAfter: kept ? args.combo : 0, points: 0 }
}

export function focusEndPoints(pnlPct: number, pointsPct: number): number {
  return Math.round(Math.max(0, pnlPct) * FOCUS.pnlPointsPerPct * (1 + pointsPct / 100))
}

export type LfaBoardRow = { rank: number; handle: string; tier: Tier; plus: number; score: number; runs: number; you: boolean }

type LfaBot = { handle: string; tier: Tier; plus: number; skill: number; pace: number }

const botCache = new Map<string, LfaBot[]>()

