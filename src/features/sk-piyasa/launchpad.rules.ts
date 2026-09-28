/**
 * launchpad — gerçek oyuncu lansmanları (M3-C, 2026-09-28).
 *
 * Kaynak: `sk-prototype/src/sim/launchpad.ts` (M1-B'de aynen taşındı). M3-C'de
 * dosyadan ÇIKANLAR — plan §0.3 "Kurgusal piyasa yapıcı YOK" (2026-09-21
 * KARAR) + `M3-MIMARI-NOTU.md` §9 D5, kaynak izi `EP9TJWWG` (launchpad
 * satırları):
 *   · `PANIC_SHARE` (rug'da "sahiplerin %35'i satar" — kalabalık yok, kimse
 *     senin yerine satmaz), `botTokens`/`holders` sayaçları (sahipler artık
 *     `SkTokenBag`ten SAYILIR).
 *   · `LAUNCH_EVERY_MS` · `STEP_MS` · `SNIPE_MS` · `FIRST`/`SECOND` ad
 *     listeleri · `Fate`/`hype`/`rugAt` — tohumdan yazılan hikâye. Bir gerçek
 *     lansmanın kaderi önceden yazılmaz.
 * KALANLAR prototiple aynı matematik: `initialToken` (dev alımı), eğri işlemi
 * (`applyTrade` ← `applyPlayerTrade`), `RUG_DROP 0.8` (artık GERÇEK OLAY
 * ETİKETİ: kurucunun satışı fiyatı en az beşte bir düşürdüyse "rug"),
 * `recentChange`, `rugDrop`, `tokenStatus`, `RESERVED_TICKERS`. Yeni:
 * `ACTIVE_MS` 6 saat işlemsiz → EXPIRED (kural ⓘ launch.status'ta yazılı).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, saat dışarıdan.
 */

import { CURVE, buyCurve, curvePrice, feeBpsAt, marketCap, newCurve, sellCurve, type Curve } from './bonding-curve.rules'
import type { Candle } from '../sk-cekirdek/sk.config'
import { seedHash, unitHash } from '../sk-cekirdek/hash.rules'

// A real player's launch. Nothing about its future is written here.
export type TokenDef = {
  id: string
  ticker: string
  name: string
  creatorId: string
  launchedAt: number
  antiSniper: boolean
  // Percent of the supply locked for the creator.
  vestPct: number
  // Creator's launch buy in virtual dollars (0 allowed).
  devBuy: number
  // Cosmetic icon index (0–2), derived from the id — not data.
  glyph: number
}

// dev = creator's launch bag (buy at launch, or selling it); rug = a dev sale that knocked ≥ 1/5 off the price;
// trade = any other curve/pool trade; position-* and liquidation = manipulation-mode positions routed through the curve;
// book = a limit-order fill between two players (does NOT touch the curve; skipped on replay).
export type TradeKind = 'dev' | 'trade' | 'rug' | 'position-open' | 'position-close' | 'liquidation' | 'book'

export type TokenTrade = { at: number; userId: string; side: 'buy' | 'sell'; quote: number; tokens: number; price: number; kind: TradeKind; dev: boolean }

// Buys spend quote dollars; sells give up tokens. dev = the creator selling their own launch bag.
export type CurveTradeInput = { at: number; userId: string; side: 'buy' | 'sell'; quote: number; tokens: number; dev: boolean; kind?: TradeKind }

export type TokenState = {
  curve: Curve
  trades: TokenTrade[]
  candles: Candle[]
  devTokens: number
  graduatedAt: number | null
  ruggedAt: number | null
  peakCap: number
  lastTradeAt: number
}

// A token with no trade for this long is EXPIRED: no new buys; selling back to the curve stays open.
export const ACTIVE_MS = 6 * 3_600_000

// A launch-bag sale that leaves the price below this share of where it was is a rug (real-event label).
export const RUG_DROP = 0.8

// Tickers of real tokens and of the game's own tokens can't be launched.
export const RESERVED_TICKERS: ReadonlySet<string> = new Set(['BTC', 'ETH', 'SOL', 'JUP', 'USDC', 'USDT', 'BONK', 'PAXG', 'KEYS', 'KEY', 'H2O', 'GOLD', 'PAL', 'SPCX', 'AAPL', 'NVDA'])

export const TICKER_BICIMI = /^[A-Z][A-Z0-9]{1,7}$/

export function tickerGecerli(t: string): boolean {
  return TICKER_BICIMI.test(t) && !RESERVED_TICKERS.has(t)
}

export function glyphOf(id: string): number {
  return Math.floor(unitHash(seedHash(`launch:${id}`), 1) * 3)
}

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
  state.lastTradeAt = Math.max(state.lastTradeAt, trade.at)
}

export function initialToken(def: TokenDef): TokenState {
  const r = buyCurve(newCurve(def.vestPct), def.devBuy, CURVE.feeBps)
  const price = curvePrice(r.curve)
  return {
    curve: r.curve,
    trades: def.devBuy > 0 ? [{ at: def.launchedAt, userId: def.creatorId, side: 'buy', quote: def.devBuy, tokens: r.out, price, kind: 'dev', dev: true }] : [],
    candles: [{ time: Math.floor(def.launchedAt / 60_000) * 60, open: price, high: price, low: price, close: price }],
    devTokens: r.out,
    graduatedAt: null,
    ruggedAt: null,
    peakCap: marketCap(r.curve),
    lastTradeAt: def.launchedAt,
  }
}

export type AppliedTrade = { quote: number; tokens: number; fee: number; crashed: boolean; priceBefore: number; priceAfter: number }

// Apply one real trade to the curve. Returns what it filled. Same inputs in the same order → the same curve (replay).
export function applyTrade(def: TokenDef, state: TokenState, trade: CurveTradeInput): AppliedTrade {
  const feeBps = feeBpsAt(def.launchedAt, def.antiSniper, trade.at)
  const before = curvePrice(state.curve)
  if (trade.side === 'buy') {
    const r = buyCurve(state.curve, trade.quote, feeBps)
    state.curve = r.curve
    if (r.graduatedNow && state.graduatedAt == null) state.graduatedAt = trade.at
    const after = curvePrice(state.curve)
    record(state, { at: trade.at, userId: trade.userId, side: 'buy', quote: trade.quote, tokens: r.out, price: after, kind: trade.kind ?? 'trade', dev: false })
    return { quote: trade.quote, tokens: r.out, fee: r.fee, crashed: false, priceBefore: before, priceAfter: after }
  }
  const amount = trade.dev ? Math.min(trade.tokens, state.devTokens) : trade.tokens
  if (amount <= 0) return { quote: 0, tokens: 0, fee: 0, crashed: false, priceBefore: before, priceAfter: before }
  const r = sellCurve(state.curve, amount, feeBps)
  state.curve = r.curve
  if (trade.dev) state.devTokens -= amount
  const after = curvePrice(state.curve)
  const crashed = trade.dev && after < before * RUG_DROP
  record(state, { at: trade.at, userId: trade.userId, side: 'sell', quote: r.out, tokens: amount, price: after, kind: crashed ? 'rug' : trade.dev ? 'dev' : (trade.kind ?? 'trade'), dev: trade.dev })
  if (crashed && state.ruggedAt == null) state.ruggedAt = trade.at
  return { quote: r.out, tokens: amount, fee: r.fee, crashed, priceBefore: before, priceAfter: after }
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

export function expiredMi(state: Pick<TokenState, 'lastTradeAt'>, now: number): boolean {
  return now - state.lastTradeAt >= ACTIVE_MS
}

export type TokenStatus = 'new' | 'pumping' | 'dumping' | 'bonding' | 'graduated' | 'rugged' | 'expired'

export function tokenStatus(def: TokenDef, state: TokenState, now: number): TokenStatus {
  if (state.ruggedAt != null) return 'rugged'
  if (state.graduatedAt != null) return 'graduated'
  if (expiredMi(state, now)) return 'expired'
  if (now - def.launchedAt < 2 * 60_000) return 'new'
  const change = recentChange(state, now, 5 * 60_000)
  if (change > 0.15) return 'pumping'
  if (change < -0.15) return 'dumping'
  return 'bonding'
}
