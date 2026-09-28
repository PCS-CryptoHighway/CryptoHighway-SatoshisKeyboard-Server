/**
 * m6 — prototipin manipülasyon/launchpad vektörleri, gerçek piyasaya uyarlanmış (M3-C, 2026-09-28).
 *
 * Kaynak: `sk-prototype/tests/m6.test.ts` (20 vektör). Taşınma cetveli —
 * "test azaldı" ile "kapsam daraldı" aynı şey değildir, hangisi olduğu yazılı:
 *   · bonding curve 5/5 → 1:1 (matematik değişmedi: `bonding-curve.rules.ts`).
 *   · likidasyon/PnL 1/1 → 1:1 (`manip-market.rules.ts`).
 *   · launchpad "player sells own launch bag" · "big launch bag sold at once = rug"
 *     → uyarlandı: kalabalık yok, `PANIC_SHARE` yok — rug GERÇEK OLAY ETİKETİ
 *     (fiyat ≥ 1/5 düştü), başka kimsenin çantası kendiliğinden satılmaz.
 *   · "same story when replayed" → uyarlandı: aynı gerçek işlemler aynı sırada
 *     → aynı eğri (sunucu tarafı `sk-piyasa.test.ts` L-serisi DB'den oynatır).
 *   · SİLİNDİ (konusu KARAR'la gitti, plan §0.3 2026-09-21 "kurgusal piyasa
 *     yapıcı YOK"): "simulated market" 6 vektör (sentetik fiyat/defter/kalabalık
 *     tepkisi/mumlar), "launches the same tokens for the same seed", "crashes a
 *     rugged token" (kaderi tohumdan), "replays presenter pushes", "manipulation
 *     board … simulated profit" (board gerçek `SkManipRealized`ten, S3-A kulvarı),
 *     "visiblePath" (prototip kabuğu). Yerlerine gerçek defter vektörleri D1–D5.
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf kalmalı.
 */

import { CURVE, buyCurve, curvePrice, feeBpsAt, graduationProgress, marketCap, newCurve, sellCurve } from '../../src/features/sk-piyasa/bonding-curve.rules'
import {
  ACTIVE_MS,
  RUG_DROP,
  applyTrade,
  expiredMi,
  initialToken,
  rugDrop,
  tickerGecerli,
  tokenStatus,
  type TokenDef,
} from '../../src/features/sk-piyasa/launchpad.rules'
import { crossedLiquidation, liquidationPrice, positionGold, positionPnl } from '../../src/features/sk-piyasa/manip-market.rules'
import { balinalar, defterOlustur, enIyiFiyatlar, eslestir, rezervP1x, type AcikEmir } from '../../src/features/sk-piyasa/manip-defter.rules'

const NOW = Date.parse('2026-09-15T16:00:00Z')

const def = (over: Partial<TokenDef> = {}): TokenDef => ({
  id: 'launch-1',
  ticker: 'HASH',
  name: 'Hash Cat',
  creatorId: 'creator',
  launchedAt: NOW,
  antiSniper: false,
  vestPct: 0,
  devBuy: 5_000,
  glyph: 0,
  ...over,
})

describe('bonding curve (1:1)', () => {
  it('raises the price as buys come in and pays the creator half the fee', () => {
    const r = buyCurve(newCurve(), 1_000, CURVE.feeBps)
    expect(curvePrice(r.curve)).toBeGreaterThan(curvePrice(newCurve()))
    expect(r.fee).toBeCloseTo(10)
    expect(r.curve.creatorFees).toBeCloseTo(5)
  })

  it('graduates at the target and meets the pool at the same price', () => {
    let c = newCurve()
    const justBefore = buyCurve(c, (CURVE.graduationQuote - 1) / (1 - CURVE.feeBps / 10_000), CURVE.feeBps).curve
    expect(justBefore.graduated).toBe(false)
    const r = buyCurve(c, CURVE.graduationQuote / (1 - CURVE.feeBps / 10_000), CURVE.feeBps)
    c = r.curve
    expect(r.graduatedNow).toBe(true)
    expect(graduationProgress(c)).toBe(1)
    const curveEnd = (CURVE.virtualQuote + CURVE.graduationQuote) ** 2 / (CURVE.virtualQuote * CURVE.virtualTokens)
    expect(curvePrice(c)).toBeCloseTo(curveEnd, 12)
    expect(curvePrice(c) / curvePrice(justBefore)).toBeCloseTo(1, 4)
    expect(CURVE.virtualTokens - (CURVE.virtualQuote * CURVE.virtualTokens) / (CURVE.virtualQuote + CURVE.graduationQuote)).toBeCloseTo(CURVE.curveTokens, 0)
    expect(marketCap(c)).toBeCloseTo(240_000, -2)
  })

  it('prices a vested launch higher for the same raise', () => {
    expect(curvePrice(newCurve(50)) / curvePrice(newCurve())).toBeCloseTo(2, 8)
    const r = buyCurve(newCurve(50), CURVE.graduationQuote / (1 - CURVE.feeBps / 10_000), CURVE.feeBps)
    expect(r.graduatedNow).toBe(true)
    expect(marketCap(r.curve)).toBeCloseTo(480_000, -2)
    expect(newCurve(95).scale).toBeCloseTo(0.2)
  })

  it('gives back what was raised when everything is sold back', () => {
    const bought = buyCurve(newCurve(), 5_000, 0)
    const sold = sellCurve(bought.curve, bought.out, 0)
    expect(sold.out).toBeCloseTo(5_000, 6)
    expect(sold.curve.raised).toBeCloseTo(0, 6)
  })

  it('charges snipers a falling fee in the first minute', () => {
    expect(feeBpsAt(0, true, 0)).toBe(CURVE.sniperStartBps)
    expect(feeBpsAt(0, true, 30_000)).toBeLessThan(CURVE.sniperStartBps)
    expect(feeBpsAt(0, true, 60_000)).toBe(CURVE.feeBps)
    expect(feeBpsAt(0, false, 0)).toBe(CURVE.feeBps)
  })
})

describe('positions (1:1)', () => {
  it('liquidates leveraged positions at 90% of the margin', () => {
    expect(liquidationPrice('long', 100, 10)).toBeCloseTo(91)
    expect(liquidationPrice('short', 100, 10)).toBeCloseTo(109)
    expect(crossedLiquidation({ side: 'long', liq: 91 }, 90)).toBe(true)
    expect(positionPnl({ side: 'short', qty: 2, entry: 100 }, 90)).toBe(20)
  })

  it('costs 1 gold per 1x, never 0', () => {
    expect(positionGold(1)).toBe(1)
    expect(positionGold(5)).toBe(5)
    expect(positionGold(0.5)).toBe(1)
  })
})

describe('launchpad — real players only', () => {
  it('lets the creator sell their own launch bag', () => {
    const d = def()
    const state = initialToken(d)
    const bag = state.devTokens
    expect(bag).toBeGreaterThan(0)
    const fill = applyTrade(d, state, { at: NOW + 5 * 60_000 + 1, userId: 'creator', side: 'sell', quote: 0, tokens: bag, dev: true })
    expect(fill.tokens).toBeCloseTo(bag)
    expect(state.devTokens).toBe(0)
    expect(fill.quote).toBeGreaterThan(0)
  })

  it('labels a launch bag sold at once as a rug — a real event, and nobody else’s bag moves', () => {
    const d = def({ devBuy: 5_000 })
    const state = initialToken(d)
    // Another real player buys in; their tokens are theirs.
    const buyer = applyTrade(d, state, { at: NOW + 60_000, userId: 'p2', side: 'buy', quote: 2_000, tokens: 0, dev: false })
    const before = curvePrice(state.curve)
    const soldBefore = state.curve.sold
    const r = applyTrade(d, state, { at: NOW + 90_001, userId: 'creator', side: 'sell', quote: 0, tokens: state.devTokens, dev: true })
    expect(r.crashed).toBe(true)
    expect(state.ruggedAt).toBe(NOW + 90_001)
    expect(state.trades.some((t) => t.kind === 'rug')).toBe(true)
    expect(curvePrice(state.curve) / before).toBeLessThan(RUG_DROP)
    expect(rugDrop(state)).toBeCloseTo(curvePrice(state.curve) / before - 1, 6)
    // No panic sale: only the dev bag left the curve; the buyer's tokens are untouched.
    expect(soldBefore - state.curve.sold).toBeCloseTo(r.tokens, 6)
    expect(state.trades.filter((t) => t.userId === 'p2')).toHaveLength(1)
    expect(state.trades.filter((t) => t.userId === 'p2')[0]!.tokens).toBeCloseTo(buyer.tokens)
  })

  it('a small launch bag sold at once is just a sale', () => {
    const d = def({ devBuy: 100 })
    const state = initialToken(d)
    applyTrade(d, state, { at: NOW + 60_000, userId: 'p2', side: 'buy', quote: 20_000, tokens: 0, dev: false })
    const r = applyTrade(d, state, { at: NOW + 60_001, userId: 'creator', side: 'sell', quote: 0, tokens: state.devTokens, dev: true })
    expect(r.crashed).toBe(false)
    expect(state.ruggedAt).toBeNull()
    expect(state.trades[state.trades.length - 1]!.kind).toBe('dev')
  })

  it('replays the same real trades to the same curve', () => {
    const d = def()
    const trades = [
      { at: NOW + 10_000, userId: 'a', side: 'buy' as const, quote: 300, tokens: 0, dev: false },
      { at: NOW + 20_000, userId: 'b', side: 'buy' as const, quote: 1_250.5, tokens: 0, dev: false },
      { at: NOW + 30_000, userId: 'a', side: 'sell' as const, quote: 0, tokens: 1_234_567.891, dev: false },
      { at: NOW + 40_000, userId: 'creator', side: 'sell' as const, quote: 0, tokens: 100_000, dev: true },
    ]
    const once = initialToken(d)
    for (const t of trades) applyTrade(d, once, t)
    const twice = initialToken(d)
    for (const t of trades) applyTrade(d, twice, t)
    expect(twice.curve).toEqual(once.curve)
    expect(twice.trades.map((t) => t.price)).toEqual(once.trades.map((t) => t.price))
    expect(twice.candles).toEqual(once.candles)
  })

  it('expires after 6 hours without a trade; selling stays possible', () => {
    const d = def()
    const state = initialToken(d)
    expect(expiredMi(state, NOW + ACTIVE_MS - 1)).toBe(false)
    expect(expiredMi(state, NOW + ACTIVE_MS)).toBe(true)
    expect(tokenStatus(d, state, NOW + ACTIVE_MS)).toBe('expired')
    expect(tokenStatus(d, state, NOW + 60_000)).toBe('new')
    const r = applyTrade(d, state, { at: NOW + ACTIVE_MS + 1, userId: 'creator', side: 'sell', quote: 0, tokens: 1_000, dev: true })
    expect(r.quote).toBeGreaterThan(0)
  })

  it('refuses reserved and malformed tickers', () => {
    for (const t of ['BTC', 'KEYS', 'H2O', 'USDC']) expect(tickerGecerli(t)).toBe(false)
    for (const t of ['hash', '1ABC', 'A', 'TOOLONGTICK']) expect(tickerGecerli(t)).toBe(false)
    for (const t of ['HASH', 'A1', 'CAT2026']) expect(tickerGecerli(t)).toBe(true)
  })
})

describe('real limit book (D1–D5)', () => {
  const o = (id: string, userId: string, side: 'BUY' | 'SELL', price: number, size: number, createdAt: number, filled = 0): AcikEmir => ({ id, userId, side, price, size, filled, createdAt })

  it('D1 · empty book is empty — no levels are invented', () => {
    const d = defterOlustur([])
    expect(d).toEqual({ bids: [], asks: [] })
    expect(enIyiFiyatlar(d)).toEqual({ bid: null, ask: null, spread: null })
  })

  it('D2 · aggregates real orders by price, best first, remaining size only', () => {
    const d = defterOlustur([o('1', 'a', 'BUY', 0.9, 100, 1), o('2', 'b', 'BUY', 0.95, 50, 2), o('3', 'c', 'BUY', 0.95, 50, 3, 20), o('4', 'd', 'SELL', 1.1, 10, 4), o('5', 'e', 'SELL', 1.05, 5, 5)])
    expect(d.bids.map((l) => [l.price, l.size, l.orders])).toEqual([[0.95, 80, 2], [0.9, 100, 1]])
    expect(d.asks.map((l) => [l.price, l.size, l.orders])).toEqual([[1.05, 5, 1], [1.1, 10, 1]])
    expect(enIyiFiyatlar(d)).toEqual({ bid: 0.95, ask: 1.05, spread: expect.closeTo(0.1, 10) })
  })

  it('D3 · matches price-time priority at the maker price, never past the taker limit', () => {
    const asks = [o('a1', 'x', 'SELL', 1.1, 10, 2), o('a2', 'y', 'SELL', 1.0, 4, 3), o('a3', 'z', 'SELL', 1.0, 4, 1), o('a4', 'w', 'SELL', 1.5, 100, 0)]
    const r = eslestir({ userId: 'taker', side: 'BUY', price: 1.1, size: 12 }, asks)
    expect(r.fills.map((f) => [f.makerId, f.price, f.qty])).toEqual([['a3', 1.0, 4], ['a2', 1.0, 4], ['a1', 1.1, 4]])
    expect(r.kalan).toBe(0)
    const r2 = eslestir({ userId: 'taker', side: 'BUY', price: 1.0, size: 12 }, asks)
    expect(r2.fills.map((f) => f.makerId)).toEqual(['a3', 'a2'])
    expect(r2.kalan).toBe(4)
  })

  it('D4 · never fills against the taker’s own order (no self-trade price painting)', () => {
    const r = eslestir({ userId: 'me', side: 'SELL', price: 1, size: 5 }, [o('b1', 'me', 'BUY', 2, 5, 1), o('b2', 'other', 'BUY', 1, 2, 2)])
    expect(r.fills.map((f) => f.makerId)).toEqual(['b2'])
    expect(r.kalan).toBe(3)
  })

  it('D5 · reserve rounds up; whales are the biggest real fills in the window, or none', () => {
    expect(rezervP1x(0.333, 100)).toBe(3330)
    expect(rezervP1x(0.3333, 100)).toBe(3333)
    expect(rezervP1x(0.33333, 100)).toBe(3334)
    expect(balinalar([], NOW, 60_000)).toEqual([])
    const etkiler = [
      { id: 'small', sizeUsd: 10, at: NOW - 1_000 },
      { id: 'big', sizeUsd: 5_000, at: NOW - 2_000 },
      { id: 'old', sizeUsd: 9_999, at: NOW - 61_000 },
      { id: 'future', sizeUsd: 9_999, at: NOW + 1 },
    ]
    expect(balinalar(etkiler, NOW, 60_000).map((e) => e.id)).toEqual(['big', 'small'])
  })
})
