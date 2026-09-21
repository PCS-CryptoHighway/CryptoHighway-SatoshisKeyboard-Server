/**
 * arcade — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/arcade.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import type { ArcadeMarketId } from '../sk-cekirdek/sk.config'
import { createRng } from '../sk-cekirdek/rng.rules'

// Up or down rounds in Jupiter Prediction Arcade format. Everyone in a round shares one pool:
// the losers' stakes go to the winners in proportion to what they put in. Entry closes at the lock.

export type ArcadeSide = 'up' | 'down'
export type Round = { id: string; market: ArcadeMarketId; openAt: number; lockAt: number; closeAt: number }
export type Pools = { up: number; down: number }

export function makeRound(market: ArcadeMarketId, lockAt: number, roundMs: number): Round {
  return { id: `${market}-${Math.round(roundMs / 1000)}s-${lockAt}`, market, openAt: lockAt - roundMs, lockAt, closeAt: lockAt + roundMs }
}

// Other players' stakes: they grow until the lock and wobble while entry is open, then freeze.
export function crowdPools(seed: string, round: Round, now: number, scale = 1): Pools {
  const rng = createRng(`${seed}:arcade:${round.id}`)
  const finalTotal = rng.range(6_000, 42_000) * scale
  const finalUpShare = Math.min(0.92, Math.max(0.08, 0.5 + rng.normal() * 0.17))
  const phase = rng.range(0, Math.PI * 2)
  const progress = Math.min(1, Math.max(0, (now - round.openAt) / (round.lockAt - round.openAt)))
  const growth = 0.18 + 0.82 * Math.pow(progress, 0.8)
  const wobble = (1 - progress) * (0.1 * Math.sin(now / 1_300 + phase) + 0.04 * Math.sin(now / 370 + phase * 2))
  const share = Math.min(0.97, Math.max(0.03, finalUpShare + wobble))
  const total = finalTotal * growth
  return { up: total * share, down: total * (1 - share) }
}

export function withStake(pools: Pools, side: ArcadeSide, stake: number): Pools {
  return side === 'up' ? { up: pools.up + stake, down: pools.down } : { up: pools.up, down: pools.down + stake }
}

// What 1 $ on this side returns if it wins, stake included.
export function payoutMultiple(pools: Pools, side: ArcadeSide): number {
  const sidePool = side === 'up' ? pools.up : pools.down
  return sidePool > 0 ? (pools.up + pools.down) / sidePool : 0
}

export type Settlement = {
  outcome: 'win' | 'loss' | 'refund'
  winningSide: ArcadeSide | null
  payout: number
  profit: number
  jackpot: boolean
}

// finalPools must include the player's own stake.
export function settle(finalPools: Pools, side: ArcadeSide, stake: number, lockPrice: number, closePrice: number): Settlement {
  if (closePrice === lockPrice) return { outcome: 'refund', winningSide: null, payout: stake, profit: 0, jackpot: false }
  const winningSide: ArcadeSide = closePrice > lockPrice ? 'up' : 'down'
  if (side !== winningSide) return { outcome: 'loss', winningSide, payout: 0, profit: -stake, jackpot: false }
  const total = finalPools.up + finalPools.down
  const winPool = winningSide === 'up' ? finalPools.up : finalPools.down
  const payout = stake * (total / winPool)
  return { outcome: 'win', winningSide, payout, profit: payout - stake, jackpot: winPool < total / 2 }
}

// Rounds line up on the clock: 1-minute rounds on the minute, 5- and 15-minute rounds on their marks.
export function runningRound(market: ArcadeMarketId, roundMs: number, now: number): Round {
  return makeRound(market, Math.floor(now / roundMs) * roundMs, roundMs)
}

// The only round you can enter: it locks when the running one closes.
export function nextRound(market: ArcadeMarketId, roundMs: number, now: number): Round {
  return makeRound(market, Math.floor(now / roundMs) * roundMs + roundMs, roundMs)
}

export type RoundResult = 'up' | 'down' | 'flat'

// Past results for simulated markets, oldest first.
export function simulatedResults(seed: string, poolId: string, lastCloseAt: number, roundMs: number, count: number): Array<{ closeAt: number; result: RoundResult }> {
  return Array.from({ length: count }, (_, i) => {
    const closeAt = lastCloseAt - (count - 1 - i) * roundMs
    return { closeAt, result: createRng(`${seed}:arcade-result:${poolId}:${closeAt}`).next() < 0.5 ? 'up' : 'down' }
  })
}

// "UP x3": how many of the latest results in a row went the same way.
export function streakOf(results: readonly RoundResult[]): { side: RoundResult; count: number } | null {
  const last = results[results.length - 1]
  if (!last || last === 'flat') return null
  let count = 0
  for (let i = results.length - 1; i >= 0 && results[i] === last; i--) count++
  return { side: last, count }
}

export type ArcadeBoardRow = { rank: number; handle: string; profit: number; rounds: number; you: boolean }

type ArcadeBot = { handle: string; stake: number; z: number; pace: number }
const botCache = new Map<string, ArcadeBot[]>()

// Presenter override: the chosen side becomes the smaller one, so a win is a jackpot.
export function jackpotPools(pools: Pools, side: ArcadeSide): Pools {
  const total = pools.up + pools.down
  const small = total * 0.12
  return side === 'up' ? { up: small, down: total - small } : { up: total - small, down: small }
}

