/**
 * launchpad — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/launchpad.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { createRng } from '../sk-cekirdek/rng.rules'
import { CURVE, buyCurve, curvePrice, feeBpsAt, marketCap, newCurve, sellCurve, type Curve } from './bonding-curve.rules'
import type { Candle } from '../sk-cekirdek/sk.config'
import { seedHash, unitHash } from '../sk-cekirdek/hash.rules'

// The launchpad: the crowd launches a virtual token every few minutes, snipers pile in, some tokens
// graduate, most fade, some are rugged. The same seed always tells the same story; the player's own
// trades and the presenter's pushes are replayed at their moments on top of it.

export type Fate = 'moon' | 'fade' | 'rug'

export type TokenDef = {
  id: string
  ticker: string
  name: string
  creator: string
  you: boolean
  launchedAt: number
  fate: Fate
  hype: number
  antiSniper: boolean
  // Percent of the supply locked for the creator.
  vestPct: number
  devBuy: number
  rugAt: number | null
  glyph: number
}

export type TradeKind = 'dev' | 'sniper' | 'crowd' | 'whale' | 'rug' | 'you'

export type TokenTrade = { at: number; side: 'buy' | 'sell'; handle: string; quote: number; tokens: number; price: number; kind: TradeKind }

// Buys spend quote dollars; sells give up tokens. dev = the creator selling their own launch bag.
export type PlayerTokenTrade = { tokenId: string; at: number; side: 'buy' | 'sell'; quote: number; tokens: number; dev: boolean }

// Presenter pushes, replayed like everything else: the creator rugs, or a whale fills the curve.
export type ForcedFlow = { tokenId: string; at: number; kind: 'rug' | 'whale' }

export type TokenState = {
  curve: Curve
  step: number
  trades: TokenTrade[]
  candles: Candle[]
  devTokens: number
  botTokens: number
  holders: number
  graduatedAt: number | null
  ruggedAt: number | null
  peakCap: number
  lastWhaleAt: number | null
}

export const STEP_MS = 5_000
export const LAUNCH_EVERY_MS = 6 * 60_000
const ACTIVE_MS = 6 * 3_600_000
const SNIPE_MS = 15_000

export const stepOf = (ms: number) => Math.floor(ms / STEP_MS)

// A launch-bag sale that leaves the price below this share of where it was is a rug (demo rule).
export const RUG_DROP = 0.8
// Share of their bags the crowd's holders dump into a rug.
const PANIC_SHARE = 0.35

// Tickers of real tokens and of the game's own tokens can't be launched.
export const RESERVED_TICKERS: ReadonlySet<string> = new Set(['BTC', 'ETH', 'SOL', 'JUP', 'USDC', 'USDT', 'BONK', 'PAXG', 'KEYS', 'KEY', 'H2O', 'GOLD', 'PAL', 'SPCX', 'AAPL', 'NVDA'])

const FIRST = ['Hash', 'Nonce', 'Block', 'Genesis', 'Keycap', 'Ember', 'Merkle', 'Halving', 'Mempool', 'Amber', 'Ledger', 'Cold', 'Signal', 'Anvil', 'Phosphor'] as const
const SECOND = ['Cat', 'Frog', 'Dog', 'Bunny', 'Duck', 'Kong', 'Ape', 'Moth', 'Hound', 'Whale', 'Mouse', 'Owl', 'Goat', 'Crab', 'Otter'] as const
const VESTS = [10, 20, 50] as const

function trim<K, V>(map: Map<K, V>, max: number) {
  if (map.size > max) map.delete(map.keys().next().value as K)
}

// The player's own launch: the crowd decides how much it cares; a rug, if any, is the player's call.
export function playerLaunch(args: { seed: string; id: string; ticker: string; name: string; creator: string; launchedAt: number; antiSniper: boolean; vestPct: number; devBuy: number }): TokenDef {
  const { seed, ...rest } = args
  const s = seedHash(`${seed}:player-launch:${args.id}`)
  const moonChance = 0.35 + Math.min(0.2, args.devBuy / 25_000) + (args.antiSniper ? 0.05 : 0) + (args.vestPct > 0 ? 0.05 : 0)
  return { ...rest, you: true, fate: unitHash(s, 1) < moonChance ? 'moon' : 'fade', hype: 0.5 + unitHash(s, 2) * 0.5, rugAt: null, glyph: Math.floor(unitHash(s, 3) * 3) }
}

const tokenHashes = new Map<string, { flow: number; holders: number; handles: string[] }>()

function touchCandle(candles: Candle[], at: number, price: number) {
  const time = Math.floor(at / 60_000) * 60
  const last = candles[candles.length - 1]
  if (last && last.time === time) {
    last.high = Math.max(last.high, price)
    last.low = Math.min(last.low, price)
    last.close = price
    return
  }
  if (last && last.time > time) return
  const open = last?.close ?? price
  candles.push({ time, open, high: Math.max(price, open), low: Math.min(price, open), close: price })
  if (candles.length > 240) candles.splice(0, candles.length - 240)
}

function record(state: TokenState, trade: TokenTrade) {
  state.trades.push(trade)
  if (state.trades.length > 60) state.trades.splice(0, state.trades.length - 60)
  touchCandle(state.candles, trade.at, trade.price)
  state.peakCap = Math.max(state.peakCap, marketCap(state.curve))
}

export function initialToken(def: TokenDef): TokenState {
  const r = buyCurve(newCurve(def.vestPct), def.devBuy, CURVE.feeBps)
  const price = curvePrice(r.curve)
  return {
    curve: r.curve,
    step: stepOf(def.launchedAt),
    trades: def.devBuy > 0 ? [{ at: def.launchedAt, side: 'buy', handle: def.creator, quote: def.devBuy, tokens: r.out, price, kind: 'dev' }] : [],
    candles: [{ time: Math.floor(def.launchedAt / 60_000) * 60, open: price, high: price, low: price, close: price }],
    devTokens: r.out,
    botTokens: 0,
    holders: def.devBuy > 0 ? 1 : 0,
    graduatedAt: null,
    ruggedAt: null,
    peakCap: marketCap(r.curve),
    lastWhaleAt: null,
  }
}

type Flow = { side: 'buy' | 'sell'; quote: number; fraction: number; kind: TradeKind }

// Apply one of the player's trades. Returns what it filled.
export function applyPlayerTrade(def: TokenDef, state: TokenState, trade: PlayerTokenTrade, handle: string): { quote: number; tokens: number; fee: number } {
  const feeBps = feeBpsAt(def.launchedAt, def.antiSniper, trade.at)
  if (trade.side === 'buy') {
    const r = buyCurve(state.curve, trade.quote, feeBps)
    state.curve = r.curve
    if (r.graduatedNow && state.graduatedAt == null) state.graduatedAt = trade.at
    record(state, { at: trade.at, side: 'buy', handle, quote: trade.quote, tokens: r.out, price: curvePrice(state.curve), kind: 'you' })
    return { quote: trade.quote, tokens: r.out, fee: r.fee }
  }
  const amount = trade.dev ? Math.min(trade.tokens, state.devTokens) : trade.tokens
  if (amount <= 0) return { quote: 0, tokens: 0, fee: 0 }
  const before = curvePrice(state.curve)
  const r = sellCurve(state.curve, amount, feeBps)
  state.curve = r.curve
  if (trade.dev) state.devTokens -= amount
  const after = curvePrice(state.curve)
  const crashed = trade.dev && after < before * RUG_DROP
  record(state, { at: trade.at, side: 'sell', handle, quote: r.out, tokens: amount, price: after, kind: crashed ? 'rug' : trade.dev ? 'dev' : 'you' })
  if (crashed) {
    if (state.ruggedAt == null) state.ruggedAt = trade.at
    // The holders panic and sell into it.
    const panic = state.botTokens * PANIC_SHARE
    if (panic > 0) {
      const p = sellCurve(state.curve, panic, feeBps)
      state.curve = p.curve
      state.botTokens -= panic
      state.holders = Math.max(1, state.holders - 3)
      record(state, { at: trade.at, side: 'sell', handle: 'crowd', quote: p.out, tokens: panic, price: curvePrice(state.curve), kind: 'crowd' })
    }
  }
  return { quote: r.out, tokens: amount, fee: r.fee }
}

// Price change over a recent window, from the candles.
export function recentChange(state: TokenState, now: number, windowMs: number): number {
  const from = (now - windowMs) / 1000
  const base = state.candles.find((c) => c.time >= from - 60) ?? state.candles[0]
  const last = state.candles[state.candles.length - 1]
  return base && last && base.open > 0 ? last.close / base.open - 1 : 0
}

// How far a rug took the price: from the last trade before it to now.
export function rugDrop(state: TokenState): number {
  const i = state.trades.findIndex((t) => t.kind === 'rug')
  if (i < 1) return 0
  return curvePrice(state.curve) / state.trades[i - 1]!.price - 1
}

export type TokenStatus = 'new' | 'pumping' | 'dumping' | 'bonding' | 'graduated' | 'rugged'

export function tokenStatus(def: TokenDef, state: TokenState, now: number): TokenStatus {
  if (state.ruggedAt != null) return 'rugged'
  if (state.graduatedAt != null) return 'graduated'
  if (now - def.launchedAt < 2 * 60_000) return 'new'
  const change = recentChange(state, now, 5 * 60_000)
  if (change > 0.15) return 'pumping'
  if (change < -0.15) return 'dumping'
  return 'bonding'
}
