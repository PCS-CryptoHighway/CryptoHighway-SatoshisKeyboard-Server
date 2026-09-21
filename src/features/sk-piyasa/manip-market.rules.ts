/**
 * manip-market — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/manip-market.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { DEMO } from '../sk-cekirdek/sk.config'
import { createRng } from '../sk-cekirdek/rng.rules'
import type { Candle } from '../sk-cekirdek/sk.config'
import { seedHash, unitHash, valueNoise } from '../sk-cekirdek/hash.rules'

// Manipulation mode's one shared simulated market. Virtual copies of in-game items trade here with
// virtual dollars; no real token or NFT changes hands. Prices never reset: every moment continues the last.
// Orders move the price: a market order walks the book, and market makers pull it back over time.

export type ManipInstrumentId = 'KEYS' | 'H2O' | 'GOLD' | 'PARAGON' | 'PAL' | 'RELIC'

export type ManipInstrument = {
  id: ManipInstrumentId
  name: string
  // Ticker with an s prefix, so a sim copy never reads like the real token.
  short: string
  unit: string
  anchor: number
  // Log-amplitude of the slow, medium and fast swings.
  vol: number
  // Dollars resting on the first book level.
  depth: number
  // Price step between book levels, as a fraction of the price.
  tick: number
  // How fast a pushed price drifts back.
  halfLifeMs: number
}

export const MANIP_INSTRUMENTS: readonly ManipInstrument[] = [
  { id: 'KEYS', name: 'Sim KEYS', short: 'sKEYS', unit: '1 sim KEYS = 100,000,000 sim key', anchor: 1.04, vol: 0.16, depth: 2_000, tick: 0.001, halfLifeMs: 4 * 60_000 },
  { id: 'H2O', name: 'Sim H2O', short: 'sH2O', unit: '1 sim H2O', anchor: 0.1, vol: 0.2, depth: 1_400, tick: 0.0012, halfLifeMs: 5 * 60_000 },
  { id: 'GOLD', name: 'Sim gold', short: 'sGOLD', unit: '100 sim gold', anchor: 1, vol: 0.18, depth: 900, tick: 0.0015, halfLifeMs: 6 * 60_000 },
  { id: 'PARAGON', name: 'Sim Paragon keyboard', short: 'sPARAGON', unit: 'floor of one sim Paragon keyboard NFT', anchor: 120, vol: 0.3, depth: 480, tick: 0.004, halfLifeMs: 12 * 60_000 },
  { id: 'PAL', name: 'Sim Primal Ancient Legendary keyboard', short: 'sPAL', unit: 'floor of one sim Primal Ancient Legendary keyboard NFT', anchor: 14_000, vol: 0.34, depth: 2_600, tick: 0.006, halfLifeMs: 20 * 60_000 },
  { id: 'RELIC', name: 'Sim relic cosmetic', short: 'sRELIC', unit: 'floor of one sim relic cosmetic NFT', anchor: 45, vol: 0.38, depth: 260, tick: 0.005, halfLifeMs: 15 * 60_000 },
]

export const MANIP_BY_ID = Object.fromEntries(MANIP_INSTRUMENTS.map((m) => [m.id, m])) as Record<ManipInstrumentId, ManipInstrument>

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const BUCKET = 5 * MINUTE
// Pushes older than this have faded to nothing.
export const LOOKBACK_MS = 4 * HOUR

const hashes = new Map<string, number>()
function h(key: string): number {
  let v = hashes.get(key)
  if (v == null) {
    v = seedHash(key)
    hashes.set(key, v)
    if (hashes.size > 200) hashes.delete(hashes.keys().next().value as string)
  }
  return v
}

// The crowd's slow valuation, before anyone pushes.
export function basePrice(seed: string, inst: ManipInstrument, t: number): number {
  const s = h(`${seed}:manip:${inst.id}`)
  const swing = 0.62 * valueNoise(s, t / (6 * HOUR)) + 0.3 * valueNoise(s ^ 0x5bd1e995, t / (45 * MINUTE)) + 0.08 * valueNoise(s ^ 0x1b873593, t / (4 * MINUTE))
  return inst.anchor * Math.exp(inst.vol * swing)
}

export type ImpactKind = 'whale-buy' | 'whale-sell' | 'pump' | 'dump' | 'you' | 'liquidation'

// A push on the price: it ramps in, holds, then market makers pull it back.
export type Impact = { instrumentId: ManipInstrumentId; at: number; kind: ImpactKind; logImpact: number; rampMs: number; halfLifeMs: number; size: number }

// The crowd's whales, pumps and dumps: at most one per instrument per five-minute bucket.
export function botImpacts(seed: string, inst: ManipInstrument, from: number, to: number): Impact[] {
  const s = h(`${seed}:manip-events:${inst.id}`)
  const out: Impact[] = []
  for (let b = Math.floor((from - LOOKBACK_MS) / BUCKET); b <= Math.floor(to / BUCKET); b++) {
    if (unitHash(s, b * 8) > 0.34) continue
    const at = b * BUCKET + Math.floor(unitHash(s, b * 8 + 1) * BUCKET)
    const roll = unitHash(s, b * 8 + 2)
    const kind: ImpactKind = roll < 0.3 ? 'whale-buy' : roll < 0.55 ? 'whale-sell' : roll < 0.8 ? 'pump' : 'dump'
    const whale = kind === 'whale-buy' || kind === 'whale-sell'
    const magnitude = (whale ? 0.012 + unitHash(s, b * 8 + 3) * 0.025 : 0.03 + unitHash(s, b * 8 + 3) * 0.06) * Math.sqrt(inst.vol / 0.2)
    out.push({
      instrumentId: inst.id,
      at,
      kind,
      logImpact: kind === 'whale-buy' || kind === 'pump' ? magnitude : -magnitude,
      rampMs: whale ? 0 : 60_000 + Math.floor(unitHash(s, b * 8 + 4) * 120_000),
      halfLifeMs: inst.halfLifeMs * (whale ? 1 : 1.5),
      size: inst.depth * (3 + unitHash(s, b * 8 + 5) * 9),
    })
  }
  return out
}

export function impactOffset(e: Impact, t: number): number {
  if (t < e.at) return 0
  const dt = t - e.at
  const ramp = e.rampMs > 0 ? Math.min(1, dt / e.rampMs) : 1
  const decay = dt > e.rampMs ? Math.pow(0.5, (dt - e.rampMs) / e.halfLifeMs) : 1
  return e.logImpact * ramp * decay
}

export function priceWith(seed: string, inst: ManipInstrument, t: number, impacts: readonly Impact[]): number {
  let offset = 0
  for (const e of impacts) if (e.instrumentId === inst.id) offset += impactOffset(e, t)
  return basePrice(seed, inst, t) * Math.exp(offset)
}

// Bot and player pushes together, for one instrument and a time window.
export function allImpacts(seed: string, inst: ManipInstrument, from: number, to: number, player: readonly Impact[]): Impact[] {
  return [...botImpacts(seed, inst, from, to), ...player.filter((e) => e.instrumentId === inst.id && e.at >= from - LOOKBACK_MS && e.at <= to)]
}

export function priceNow(seed: string, inst: ManipInstrument, t: number, player: readonly Impact[]): number {
  return priceWith(seed, inst, t, allImpacts(seed, inst, t, t, player))
}

export function changeOver(seed: string, inst: ManipInstrument, now: number, agoMs: number, player: readonly Impact[]): number {
  const impacts = allImpacts(seed, inst, now - agoMs, now, player)
  return priceWith(seed, inst, now, impacts) / priceWith(seed, inst, now - agoMs, impacts) - 1
}

// One-minute candles sampled every five seconds.
export function manipCandles(seed: string, inst: ManipInstrument, end: number, minutes: number, player: readonly Impact[]): Candle[] {
  const endMinute = Math.floor(end / MINUTE) * MINUTE
  const start = endMinute - (minutes - 1) * MINUTE
  const impacts = allImpacts(seed, inst, start, end, player)
  const out: Candle[] = []
  for (let m = start; m <= endMinute; m += MINUTE) {
    let open = 0
    let high = -Infinity
    let low = Infinity
    let close = 0
    for (let s = 0; s < 12; s++) {
      const t = Math.min(end, m + s * 5_000)
      const p = priceWith(seed, inst, t, impacts)
      if (s === 0) open = p
      high = Math.max(high, p)
      low = Math.min(low, p)
      close = p
      if (t >= end) break
    }
    out.push({ time: m / 1000, open, high, low, close })
  }
  return out
}

export type BookLevel = { price: number; size: number }
export type Book = { bids: BookLevel[]; asks: BookLevel[] }

// Resting orders around the price, in dollars per level; sizes breathe every second.
export function bookAt(seed: string, inst: ManipInstrument, mid: number, t: number, levels = 12): Book {
  const s = h(`${seed}:book:${inst.id}`)
  const second = Math.floor(t / 1000)
  const side = (dir: 1 | -1) =>
    Array.from({ length: levels }, (_, i) => ({
      price: mid * (1 + dir * inst.tick * (i + 0.5)),
      size: inst.depth * (1 + 0.35 * i) * (0.55 + 0.9 * unitHash(s ^ (dir > 0 ? 0 : 0x68e31da4), second * 31 + i)),
    }))
  return { bids: side(-1), asks: side(1) }
}

export type Fill = { avgPrice: number; lastPrice: number; notional: number; qty: number; logImpact: number; levels: number }

// A market order walks the book, sized in dollars or in units. Past the shown levels the book keeps thinning,
// and it runs out once the price has moved 50x up or 98% down.
export function walkBook(book: Book, inst: ManipInstrument, mid: number, side: 'buy' | 'sell', amount: number, unit: 'usd' | 'qty' = 'usd'): Fill {
  const levels = side === 'buy' ? book.asks : book.bids
  const dir = side === 'buy' ? 1 : -1
  let remaining = amount
  let qty = 0
  let notional = 0
  let last = mid
  let touched = 0
  const take = (price: number, size: number) => {
    const capacity = unit === 'usd' ? size : size / price
    const fill = Math.min(remaining, capacity)
    const units = unit === 'usd' ? fill / price : fill
    qty += units
    notional += units * price
    remaining -= fill
    last = price
    touched++
  }
  for (const lv of levels) {
    if (remaining <= 1e-12) break
    take(lv.price, lv.size)
  }
  let price = last
  let size = levels[levels.length - 1]?.size ?? inst.depth
  while (remaining > 1e-12 && price < mid * 50 && price > mid * 0.02) {
    price *= 1 + dir * inst.tick * 1.6
    size = Math.max(size * 0.92, inst.depth * 0.25)
    take(price, size)
  }
  return { avgPrice: qty > 0 ? notional / qty : mid, lastPrice: last, notional, qty, logImpact: Math.log(last / mid), levels: touched }
}

// The crowd answers a big push: momentum bots chase it, or sellers fade it. The same order always gets the same answer.
export function crowdReaction(seed: string, inst: ManipInstrument, orderId: string, at: number, logImpact: number): Impact | null {
  const push = Math.abs(logImpact)
  if (push < 0.004) return null
  const s = seedHash(`${seed}:reaction:${orderId}`)
  const roll = unitHash(s, 1)
  const follow = Math.min(0.45, push * 9)
  if (roll >= follow + 0.3) return null
  const dir = Math.sign(logImpact) * (roll < follow ? 1 : -1)
  const magnitude = push * (0.4 + unitHash(s, 2) * 0.9)
  return {
    instrumentId: inst.id,
    at: at + 2_000 + Math.floor(unitHash(s, 3) * 6_000),
    kind: dir > 0 ? 'pump' : 'dump',
    logImpact: dir * magnitude,
    rampMs: 20_000 + Math.floor(unitHash(s, 4) * 40_000),
    halfLifeMs: inst.halfLifeMs,
    size: inst.depth * (4 + magnitude * 200),
  }
}

export type Print = { at: number; side: 'buy' | 'sell'; price: number; size: number; kind: 'crowd' | ImpactKind }

// The live tape: prices and sizes, no names (names open with the records after the cutoff).
export function tapeAt(seed: string, inst: ManipInstrument, now: number, impacts: readonly Impact[], count = 14): Print[] {
  const s = h(`${seed}:tape:${inst.id}`)
  const out: Print[] = []
  const nowSec = Math.floor(now / 1000)
  for (let sec = nowSec; out.length < count && sec > nowSec - 90; sec--) {
    const n = unitHash(s, sec * 3) < 0.45 ? 2 : 1
    for (let i = 0; i < n; i++) {
      const at = sec * 1000 + Math.floor(unitHash(s, sec * 7 + i) * 1000)
      if (at > now) continue
      const p = priceWith(seed, inst, at, impacts)
      const up = p >= priceWith(seed, inst, at - 2_000, impacts)
      const side: 'buy' | 'sell' = up !== unitHash(s, sec * 11 + i) < 0.3 ? 'buy' : 'sell'
      out.push({ at, side, price: p * (1 + (side === 'buy' ? 0.5 : -0.5) * inst.tick), size: inst.depth * (0.02 + unitHash(s, sec * 13 + i) ** 2 * 0.45), kind: 'crowd' })
    }
  }
  for (const e of impacts) {
    if (e.instrumentId !== inst.id || e.at > now || e.at <= now - 90_000) continue
    out.push({ at: e.at, side: e.logImpact >= 0 ? 'buy' : 'sell', price: priceWith(seed, inst, Math.min(now, e.at + Math.max(1, e.rampMs)), impacts), size: e.size, kind: e.kind })
  }
  return out.sort((a, b) => b.at - a.at).slice(0, count)
}

// Whales, pumps and dumps on every instrument in the window, newest first.
export function recentAlarms(seed: string, now: number, windowMs: number, player: readonly Impact[]): Impact[] {
  const out: Impact[] = []
  for (const inst of MANIP_INSTRUMENTS) {
    for (const e of allImpacts(seed, inst, now - windowMs, now, player)) {
      if (e.kind === 'you' || e.kind === 'liquidation' || e.at > now || e.at <= now - windowMs) continue
      out.push(e)
    }
  }
  return out.sort((a, b) => b.at - a.at)
}

// The crowd's pushes between two moments, for the records that open after a cutoff.
export function pushesBetween(seed: string, from: number, to: number): Impact[] {
  const out: Impact[] = []
  for (const inst of MANIP_INSTRUMENTS) for (const e of botImpacts(seed, inst, from, to)) if (e.at > from && e.at <= to) out.push(e)
  return out
}

// Leveraged position on a virtual copy: 1 gold per 1x to open, margin in virtual dollars.
export type ManipPosition = {
  id: string
  instrumentId: ManipInstrumentId
  side: 'long' | 'short'
  margin: number
  leverage: number
  notional: number
  qty: number
  entry: number
  liq: number
  openedAt: number
  gold: number
  keyboardId: string
  keyboardName: string
}

export function liquidationPrice(side: 'long' | 'short', entry: number, leverage: number): number {
  const loss = DEMO.manipulation.liquidationLossPct / 100
  return side === 'long' ? entry * (1 - loss / leverage) : entry * (1 + loss / leverage)
}

export function positionPnl(pos: Pick<ManipPosition, 'side' | 'qty' | 'entry'>, price: number): number {
  return pos.side === 'long' ? pos.qty * (price - pos.entry) : pos.qty * (pos.entry - price)
}

export function crossedLiquidation(pos: Pick<ManipPosition, 'side' | 'liq'>, price: number): boolean {
  return pos.side === 'long' ? price <= pos.liq : price >= pos.liq
}
