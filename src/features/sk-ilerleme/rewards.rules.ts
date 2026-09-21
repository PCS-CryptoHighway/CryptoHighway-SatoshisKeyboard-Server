/**
 * rewards — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/rewards.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

// Leaderboard rewards. Each Craft KEYS lane pays a fixed 625 KEYS a day to its top 100 on a steep curve:
// reward = pool / (H100 × rank), so rank 1 gets ~120.5, rank 100 ~1.2, and the lane adds up to exactly 625.

export const LANE_POOL_KEYS = 625
export const PAID_RANKS = 100

const harmonicCache = new Map<number, number>()

export function harmonic(n: number): number {
  const hit = harmonicCache.get(n)
  if (hit != null) return hit
  let h = 0
  for (let i = 1; i <= n; i++) h += 1 / i
  harmonicCache.set(n, h)
  return h
}

export function laneReward(rank: number, pool = LANE_POOL_KEYS, paid = PAID_RANKS): number {
  if (!(rank >= 1) || rank > paid) return 0
  return pool / (harmonic(paid) * rank)
}

// Team lane: the team's reward is split among its best five by contribution; negative contributions get nothing.
export function teamSplit(values: readonly number[]): number[] {
  const positive = values.map((v) => Math.max(0, v))
  const total = positive.reduce((a, b) => a + b, 0)
  return total > 0 ? positive.map((v) => v / total) : values.map(() => 0)
}

// The token account opened by a player's first KEYS reward costs rent, taken from that reward.
export const TOKEN_ACCOUNT_RENT_SOL = 0.00203928

export function rentInKeys(solUsd: number, keysUsd: number): number {
  return (TOKEN_ACCOUNT_RENT_SOL * solUsd) / keysUsd
}
