/**
 * events — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/events.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { createRng } from '../sk-cekirdek/rng.rules'
import { sayiMetni } from '../sk-cekirdek/sayi.rules'
import { DAY_MS, utcMidnight } from '../sk-topluluk/competition.rules'

// YES or NO contracts on real-world events, the way Jupiter Predict runs them: the price is the chance,
// a correct contract pays $1, and the market closes with the event's result, not with trading.

export type EventCategory = 'crypto' | 'economics' | 'sports'

export type EventMarket = {
  id: string
  category: EventCategory
  title: string
  detail: string
  createdAt: number
  closesAt: number
  // Crypto events resolve YES when the Binance price at the close is above the line.
  line: { symbol: string; price: number } | null
  // Demo events: the simulated result is drawn when the event is listed.
  simulatedYes: boolean | null
  resolved: { yes: boolean; at: number; price: number | null } | null
}

const HOUR = 3_600_000

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// Standard normal CDF, Abramowitz and Stegun 26.2.17.
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x))
  const d = 0.3989423 * Math.exp((-x * x) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return x > 0 ? 1 - p : p
}

export const CRYPTO_LINES = [
  { symbol: 'BTCUSDT', name: 'Bitcoin', step: 250, hourlyVol: 0.006 },
  { symbol: 'ETHUSDT', name: 'Ethereum', step: 10, hourlyVol: 0.008 },
  { symbol: 'SOLUSDT', name: 'Solana', step: 1, hourlyVol: 0.011 },
] as const

// The chance, in cents, that the price finishes above the line.
export function lineYesCents(price: number, line: number, msLeft: number, hourlyVol: number): number {
  if (msLeft <= 0) return price > line ? 99 : 1
  const hours = Math.max(msLeft / HOUR, 1 / 120)
  return clamp(Math.round(normCdf(Math.log(price / line) / (hourlyVol * Math.sqrt(hours))) * 100), 1, 99)
}

// A line just above the price, closing at the full hour after next: close to a coin flip when listed.
// laterHours pushes the close further out when that hour's line was already settled.
export function cryptoMarket(symbol: (typeof CRYPTO_LINES)[number]['symbol'], price: number, now: number, laterHours = 0): EventMarket {
  const def = CRYPTO_LINES.find((c) => c.symbol === symbol)!
  const closesAt = Math.ceil(now / HOUR) * HOUR + HOUR * (1 + laterHours)
  const line = Math.ceil(price / def.step) * def.step
  const hour = new Date(closesAt).toISOString().slice(11, 16)
  return {
    id: `crypto-${symbol}-${closesAt}`,
    category: 'crypto',
    // Başlık yalnız EN (detail de EN); sayı tek biçimleyiciden (KARAR 52 i).
    title: `${def.name} above $${sayiMetni(line, 'en', { min: 0, max: 3 })} at ${hour} UTC?`,
    detail: 'Resolves with the Binance price at the close.',
    createdAt: now,
    closesAt,
    line: { symbol, price: line },
    simulatedYes: null,
    resolved: null,
  }
}

const MATCHES = [
  ['Harbor City FC', 'North Ridge United'],
  ['Cape Falcons', 'Old Mill Rovers'],
  ['Red Quarry', 'Lakeside Athletic'],
  ['Westgate Owls', 'Ironbridge Town'],
] as const

const MACRO = [
  { title: 'Demo inflation print above 3.0%?', detail: 'A demo economic release with a simulated result.' },
  { title: 'Demo rate decision: rates held?', detail: 'A demo central bank meeting with a simulated result.' },
] as const

// Sports and economics events for a UTC day. Their results are simulated in the prototype.
export function demoMarkets(seed: string, now: number): EventMarket[] {
  const day = utcMidnight(now)
  const rng = createRng(`${seed}:events:${day}`)
  const pick = <T,>(items: readonly T[]) => items[rng.int(0, items.length - 1)]!
  const at = (hour: number) => {
    const t = day + hour * HOUR
    return t > now ? t : t + DAY_MS
  }
  const matchA = pick(MATCHES)
  const matchB = MATCHES[(MATCHES.indexOf(matchA) + 1) % MATCHES.length]!
  const macro = pick(MACRO)
  const make = (id: string, category: EventCategory, title: string, detail: string, closesAt: number): EventMarket => ({
    id: `${id}-${closesAt}`,
    category,
    title,
    detail,
    createdAt: closesAt - 10 * HOUR,
    closesAt,
    line: null,
    simulatedYes: rng.next() < 0.5,
    resolved: null,
  })
  return [
    make('sports-a', 'sports', `${matchA[0]} to beat ${matchA[1]}?`, 'A demo match with a simulated result.', at(19)),
    make('sports-b', 'sports', `${matchB[0]} to beat ${matchB[1]}?`, 'A demo match with a simulated result.', at(21.5)),
    make('macro', 'economics', macro.title, macro.detail, at(14)),
  ]
}

// Demo events drift toward their simulated result as the close nears, the way a real market converges.
export function demoYesCents(m: EventMarket, seed: string, now: number): number {
  const rng = createRng(`${seed}:event-price:${m.id}`)
  const start = rng.range(0.3, 0.7)
  const phase = rng.range(0, Math.PI * 2)
  const progress = clamp((now - m.createdAt) / (m.closesAt - m.createdAt), 0, 1)
  const target = m.simulatedYes ? 0.96 : 0.04
  const wobble = (0.07 * Math.sin(now / 41_000 + phase) + 0.03 * Math.sin(now / 7_300 + phase * 3)) * (1 - progress)
  return clamp(Math.round((start + (target - start) * progress ** 2.4 + wobble) * 100), 1, 99)
}

// A correct contract pays $1 a share.
export function eventPayout(shares: number, side: 'yes' | 'no', yes: boolean): number {
  return (side === 'yes') === yes ? shares : 0
}
