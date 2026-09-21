/**
 * merge-fall — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/merge-fall.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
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

// Merge Fall, a Play module: keycaps fall into a box, and two keycaps of the same tier that touch become one
// keycap of the next tier, from Standard up to Primal Ancient Legendary. The box overflowing ends the game.
// Fall speed follows BTC's live 1-minute volatility: slow when the market is calm, fast when it moves.
// Every number here is a demo value.

export const MF = {
  cols: 6,
  rows: 9,
  // Out of 10,000: new keycaps are Standard to Legendary.
  spawnBps: [4_600, 3_000, 1_700, 700],
  softDropMs: 45,
  goldPerPoints: 400,
  goldCap: 25,
  // A presenter spike adds this much to the measured range.
  spikePct: 0.35,
} as const

export const MF_TIERS: readonly Tier[] = ['standard', 'paragon', 'ancient', 'legendary', 'ancient-legendary', 'primal', 'pal']
export const PAL_TIER = MF_TIERS.length - 1

export type MfTile = { id: number; tier: number }
export type MfCells = ReadonlyArray<MfTile | null>

export const cellIndex = (col: number, row: number) => row * MF.cols + col

export function emptyCells(): (MfTile | null)[] {
  return Array.from({ length: MF.cols * MF.rows }, () => null)
}

// The row a keycap dropped into this column comes to rest on; -1 when the column is full.
export function landingRow(cells: MfCells, col: number): number {
  for (let row = MF.rows - 1; row >= 0; row--) if (!cells[cellIndex(col, row)]) return row
  return -1
}

export function spawnTier(seed: number, index: number): number {
  let x = unitHash(seed, index * 3 + 1) * 10_000
  for (let t = 0; t < MF.spawnBps.length; t++) {
    x -= MF.spawnBps[t]!
    if (x < 0) return t
  }
  return 0
}

// Points for making a keycap of this tier: 20, 60, 180 … 4,860 for Primal Ancient Legendary.
export function tierPoints(tier: number): number {
  return tier <= 0 ? 0 : 20 * 3 ** (tier - 1)
}

// Merges set off by one drop multiply: the second pays 1.5x, the third 2x.
export function chainMultiplier(chain: number): number {
  return 1 + 0.5 * Math.max(0, chain - 1)
}

// BTC's range over the last minute, as a percent of the last price.
export function rangePct(samples: ReadonlyArray<{ t: number; price: number }>, now: number): number {
  const recent = samples.filter((s) => s.t >= now - 60_000 && s.t <= now)
  if (recent.length < 2) return 0
  let lo = Infinity
  let hi = -Infinity
  for (const s of recent) {
    lo = Math.min(lo, s.price)
    hi = Math.max(hi, s.price)
  }
  return ((hi - lo) / recent[recent.length - 1]!.price) * 100
}

// A calm minute (0.02%) lets a keycap fall a row in about 0.63 s; a wild one (0.3%) in 0.19 s.
export function fallMsPerRow(volPct: number): number {
  return Math.round(Math.min(760, Math.max(160, 760 / (1 + Math.max(0, volPct) * 10))))
}

export type MfEvent = { col: number; row: number; fromTier: number; toTier: number; chain: number; points: number }

// Below first, then left, right and above.
const NEIGHBORS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [-1, 0],
  [1, 0],
  [0, -1],
]

// Every column falls to the bottom. Returns the ids that moved.
function settle(cells: (MfTile | null)[]): number[] {
  const moved: number[] = []
  for (let col = 0; col < MF.cols; col++) {
    let write = MF.rows - 1
    for (let row = MF.rows - 1; row >= 0; row--) {
      const t = cells[cellIndex(col, row)]
      if (!t) continue
      if (row !== write) {
        cells[cellIndex(col, write)] = t
        cells[cellIndex(col, row)] = null
        moved.push(t.id)
      }
      write--
    }
  }
  return moved
}

// Two touching keycaps of a tier become one of the next tier where the moving one was; the box settles and
// anything that moved is checked again. Primal Ancient Legendary is the top: it merges no further.
export function resolveMerges(cells: (MfTile | null)[], active: readonly number[]): MfEvent[] {
  const events: MfEvent[] = []
  let queue = [...active]
  let chain = 0
  for (let guard = 0; queue.length > 0 && guard < 1_000; guard++) {
    const id = queue.shift()!
    const at = cells.findIndex((c) => c?.id === id)
    if (at < 0) continue
    const tile = cells[at]!
    if (tile.tier >= PAL_TIER) continue
    const col = at % MF.cols
    const row = Math.floor(at / MF.cols)
    let partner = -1
    for (const [dc, dr] of NEIGHBORS) {
      const c = col + dc
      const r = row + dr
      if (c < 0 || c >= MF.cols || r < 0 || r >= MF.rows) continue
      if (cells[cellIndex(c, r)]?.tier === tile.tier) {
        partner = cellIndex(c, r)
        break
      }
    }
    if (partner < 0) continue
    const gone = cells[partner]!.id
    cells[partner] = null
    queue = queue.filter((q) => q !== gone)
    chain += 1
    const toTier = tile.tier + 1
    cells[at] = { id: tile.id, tier: toTier }
    events.push({ col, row, fromTier: tile.tier, toTier, chain, points: Math.round(tierPoints(toTier) * chainMultiplier(chain)) })
    for (const m of [tile.id, ...settle(cells)]) if (!queue.includes(m)) queue.push(m)
  }
  return events
}

// Drops a keycap into a column and resolves every merge it sets off. placed is false when the box overflows.
export function dropKeycap(cells: MfCells, col: number, tile: MfTile): { cells: (MfTile | null)[]; events: MfEvent[]; placed: boolean } {
  const next = [...cells]
  const row = landingRow(next, col)
  if (row < 0) return { cells: next, events: [], placed: false }
  next[cellIndex(col, row)] = tile
  return { cells: next, events: resolveMerges(next, [tile.id]), placed: true }
}

const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'relic']
const DROP_CHANCE = [0, 0, 0.02, 0.05, 0.12, 0.25, 0.6]
// Out of 10,000 per tier made: common, rare, epic, relic.
const RARITY_WEIGHTS: ReadonlyArray<readonly number[]> = [
  [10_000, 0, 0, 0],
  [10_000, 0, 0, 0],
  [9_000, 1_000, 0, 0],
  [8_000, 1_700, 300, 0],
  [6_000, 3_000, 900, 100],
  [4_000, 3_500, 2_000, 500],
  [1_000, 3_500, 4_000, 1_500],
]

export function mfDropChance(tier: number): number {
  return DROP_CHANCE[Math.max(0, Math.min(PAL_TIER, tier))]!
}

// A cosmetic drop for a merge. guaranteed: the player's first drop in Merge Fall.
export function mfDropRoll(args: { seed: string; gameId: string; index: number; tier: number; guaranteed: boolean }): { rarity: Rarity; pickBps: number } | null {
  const s = seedHash(`${args.seed}:mf-drop:${args.gameId}:${args.index}`)
  if (!args.guaranteed && unitHash(s, 1) >= mfDropChance(args.tier)) return null
  const weights = RARITY_WEIGHTS[Math.max(0, Math.min(PAL_TIER, args.tier))]!
  let x = unitHash(s, 2) * 10_000
  let rarity: Rarity = 'common'
  for (let i = 0; i < RARITIES.length; i++) {
    x -= weights[i]!
    if (x < 0) {
      rarity = RARITIES[i]!
      break
    }
  }
  return { rarity, pickBps: Math.floor(unitHash(s, 3) * 10_000) }
}

export function mfGold(score: number): number {
  return Math.min(MF.goldCap, Math.floor(score / MF.goldPerPoints))
}

export type MfBoardRow = { rank: number; handle: string; tier: Tier; plus: number; score: number; games: number; you: boolean }

type MfBot = { handle: string; tier: Tier; plus: number; skill: number; pace: number }

const botCache = new Map<string, MfBot[]>()

