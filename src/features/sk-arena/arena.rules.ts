/**
 * arena — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/arena.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { MARKETS, type MarketId } from '../sk-cekirdek/sk.config'
import { createRng } from '../sk-cekirdek/rng.rules'
import type { Rarity } from '../sk-klavye/cosmetics.rules'
import { seedHash, valueNoise } from '../sk-cekirdek/hash.rules'
import { leverageOf, type Tier } from '../sk-klavye/keyboard.rules'

// PvP Arena, a Play module in two formats. Duel: one on one for 1, 3 or 5 minutes; both play the same market with
// the same virtual balance and their own keyboard's leverage, the higher percent PnL wins, and an ELO league ranks
// duelists. Battle royale: 20 players start in the same market, every minute the lowest PnL is out, and the last
// one standing wins. Rewards: H2O, gold and cosmetics. Opponents are bots in the prototype; numbers are demo values.

export const ARENA = {
  balance: 1_000,
  duelDurationsMs: [60_000, 180_000, 300_000],
  eloStart: 1_200,
  eloK: 32,
  // PnL within this many percentage points is a draw.
  drawBandPct: 0.01,
  royalePlayers: 20,
  royaleEveryMs: 10 * 60_000,
  royaleLobbyMs: 5 * 60_000,
  eliminationMs: 60_000,
  fastEliminationMs: 10_000,
  royaleMarkets: ['BTC', 'ETH', 'SOL'] as readonly MarketId[],
} as const

export type ArenaOutcome = 0 | 0.5 | 1

export function expectedScore(elo: number, opponentElo: number): number {
  return 1 / (1 + 10 ** ((opponentElo - elo) / 400))
}

export function eloDelta(elo: number, opponentElo: number, outcome: ArenaOutcome, k: number = ARENA.eloK): number {
  return Math.round(k * (outcome - expectedScore(elo, opponentElo)))
}

export function duelOutcome(youPct: number, themPct: number): ArenaOutcome {
  if (Math.abs(youPct - themPct) < ARENA.drawBandPct) return 0.5
  return youPct > themPct ? 1 : 0
}

export type League = { id: string; name: string; from: number }

export const LEAGUES: readonly League[] = [
  { id: 'copper', name: 'Copper', from: 0 },
  { id: 'iron', name: 'Iron', from: 1_100 },
  { id: 'steel', name: 'Steel', from: 1_300 },
  { id: 'titanium', name: 'Titanium', from: 1_500 },
  { id: 'obsidian', name: 'Obsidian', from: 1_700 },
  { id: 'genesis', name: 'Genesis', from: 1_900 },
]

export function leagueOf(elo: number): League {
  let league = LEAGUES[0]!
  for (const l of LEAGUES) if (elo >= l.from) league = l
  return league
}

export type ArenaBot = { id: string; handle: string; tier: Tier; plus: number; leverage: number; elo: number; skill: number; bias: 1 | -1; seed: number }

function botTier(u: number, high: boolean): Tier {
  if (u < 0.45) return 'standard'
  if (u < 0.73) return 'paragon'
  if (u < 0.9) return 'ancient'
  return high && u > 0.97 ? 'ancient-legendary' : 'legendary'
}

// A bot's percent PnL: the share of the market move it catches on its side, a skill edge, its own timing noise and
// its trading costs, all at its keyboard's leverage. A bot can lose its whole balance but no more.
export function botPnlPct(bot: ArenaBot, elapsedMs: number, marketRet: number): number {
  const minutes = Math.max(0, elapsedMs) / 60_000
  const ride = bot.bias * marketRet * (0.4 + 0.6 * bot.skill)
  const edge = (bot.skill - 0.5) * 0.0012 * minutes
  const noise = 0.0015 * valueNoise(bot.seed, elapsedMs / 25_000) * Math.sqrt(Math.min(1, minutes))
  const costs = 0.0007 * Math.min(3, 1 + minutes)
  return Math.max(-100, (ride + edge + noise - costs) * bot.leverage * 100)
}

// Royales start every ten minutes on the clock; the lobby opens five minutes before.
export function royaleSchedule(now: number): { startsAt: number; lobbyOpensAt: number; market: MarketId } {
  const startsAt = Math.ceil((now + 1) / ARENA.royaleEveryMs) * ARENA.royaleEveryMs
  return { startsAt, lobbyOpensAt: startsAt - ARENA.royaleLobbyMs, market: royaleMarket(startsAt) }
}

export function royaleMarket(startsAt: number): MarketId {
  const markets = ARENA.royaleMarkets.filter((m) => MARKETS.some((x) => x.id === m))
  return markets[Math.floor(startsAt / ARENA.royaleEveryMs) % markets.length]!
}

export type Contender = { id: string; pnlPct: number; out: boolean }

// The lowest PnL still standing goes out. On a tie, the one listed later goes (demo tie-break).
export function nextOut(contenders: readonly Contender[]): string | null {
  const alive = contenders.filter((c) => !c.out)
  if (alive.length <= 1) return null
  let worst = alive[0]!
  for (const c of alive) if (c.pnlPct <= worst.pnlPct) worst = c
  return worst.id
}

// The first player out finishes 20th; the last one standing is 1st.
export function placeForOut(outsSoFar: number, players: number = ARENA.royalePlayers): number {
  return players - outsSoFar
}

export function duelGold(outcome: ArenaOutcome): number {
  return outcome === 1 ? 10 : outcome === 0.5 ? 5 : 0
}

export function royaleGold(place: number): number {
  return place === 1 ? 50 : place === 2 ? 30 : place === 3 ? 20 : place <= 10 ? 5 : 1
}

// The winner rolls an epic cosmetic, the rest of the podium a rare one.
export function royaleCosmetic(place: number): Rarity | null {
  return place === 1 ? 'epic' : place <= 3 ? 'rare' : null
}

// Arena points for the daily board: a win is worth more against a stronger opponent.
export function duelPoints(outcome: ArenaOutcome, elo: number, opponentElo: number): number {
  if (outcome === 1) return Math.round(100 * Math.max(0.5, Math.min(2, opponentElo / Math.max(1, elo))))
  return outcome === 0.5 ? 40 : 10
}

export function royalePoints(place: number): number {
  return place === 1 ? 600 : place === 2 ? 400 : place === 3 ? 300 : place <= 10 ? 120 : 30
}

export type ArenaBoardRow = { rank: number; handle: string; tier: Tier; plus: number; points: number; matches: number; you: boolean }

type BoardBot = { handle: string; tier: Tier; plus: number; skill: number; pace: number }

const botCache = new Map<string, BoardBot[]>()

