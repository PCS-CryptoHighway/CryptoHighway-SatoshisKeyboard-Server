/**
 * perps — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/perps.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 */

import type { Market } from '../../src/features/sk-cekirdek/sk.config'
import { MAINTENANCE_RATE, checkTriggers, closePosition, markPosition, nextTrailAnchor, openPosition, quote } from '../../src/features/sk-piyasa/perps.rules'

const BTC: Market = {
  id: 'BTC',
  symbol: 'BTCUSDT',
  name: 'Bitcoin',
  openFeeBps: 6,
  closeFeeBps: 6,
  impactUsdPerBps: 2_500_000,
  borrowPctPerHour: 0.0012,
  slippageBps: 1,
}

const base = { id: 'p1', market: BTC, margin: 1_000, markPrice: 100, now: 0, keyboardId: 'kb' }

describe('perps engine', () => {
  it('pays the exact move when costs are gifted', () => {
    const long = openPosition({ ...base, side: 'long', leverage: 5, waived: true })
    expect(markPosition(long, 101, 15_000).pnlNet).toBeCloseTo(50, 9)
    const short = openPosition({ ...base, side: 'short', leverage: 5, waived: true })
    expect(markPosition(short, 101, 15_000).pnlNet).toBeCloseTo(-50, 9)
  })

  it('charges open, impact, slippage, borrow and close costs', () => {
    const pos = openPosition({ ...base, side: 'long', leverage: 10 })
    const q = quote(BTC, 'long', 1_000, 10, 100)
    expect(q.openFee).toBeCloseTo(6, 9)
    const closed = closePosition(pos, 100, 3_600_000, 'manual')
    expect(closed.costs.borrow).toBeCloseTo(0.12, 9)
    const sum = closed.costs.open + closed.costs.impact + closed.costs.slippage + closed.costs.borrow + closed.costs.close
    expect(closed.costs.total).toBeCloseTo(sum, 9)
    expect(closed.pnlNet).toBeCloseTo(-closed.costs.total, 6)
  })

  it('puts the liquidation price where equity meets maintenance', () => {
    for (const side of ['long', 'short'] as const) {
      for (const leverage of [2, 10, 50, 250]) {
        const pos = openPosition({ ...base, side, leverage })
        const liq = markPosition(pos, 100, 0).liqPrice
        expect(markPosition(pos, liq, 0).equity).toBeCloseTo(pos.size * MAINTENANCE_RATE, 6)
      }
    }
  })

  it('fires stop-loss, take-profit, trailing stop and liquidation', () => {
    const pos = openPosition({ ...base, side: 'long', leverage: 5, sl: 99, tp: 102 })
    expect(checkTriggers(pos, 100, 0)).toBeNull()
    expect(checkTriggers(pos, 98.9, 0)).toBe('stop-loss')
    expect(checkTriggers(pos, 102.1, 0)).toBe('take-profit')

    const trail = openPosition({ ...base, side: 'long', leverage: 5, trailPct: 1 })
    const moved = { ...trail, trailAnchor: nextTrailAnchor(trail, 110) }
    expect(checkTriggers(moved, 109, 0)).toBeNull()
    expect(checkTriggers(moved, 108.8, 0)).toBe('trailing-stop')

    const risky = openPosition({ ...base, side: 'short', leverage: 250 })
    expect(checkTriggers(risky, 100.5, 0)).toBe('liquidation')
  })

  it('pays nothing back on liquidation', () => {
    const pos = openPosition({ ...base, side: 'long', leverage: 250 })
    const closed = closePosition(pos, 99.5, 0, 'liquidation')
    expect(closed.payout).toBe(0)
    expect(closed.pnlNet).toBe(-1_000)
  })
})
