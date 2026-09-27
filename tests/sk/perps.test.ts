/**
 * perps — prototipin test vektörleri (M1-B, 2026-09-21) + SK_1 10 bps
 * vektörleri (M1-D S1-a, 2026-09-27).
 *
 * Kaynak: `sk-prototype/tests/perps.test.ts`. Koşucu vitest → jest (ikisinde
 * de `describe/it/expect` globaldir).
 *
 * ⚠ M1-D S1-a: fikstür artık elle yazılmış bir BTC pazarı DEĞİL, tablonun
 *   kendisi (`MARKET_BY_ID.BTC`, ücret KARAR 3 = 10 bps, `UCGHJ635`).
 *   Prototipin tek sayı beklentisi (`q.openFee` 6) tabloyla 10 oldu; öbür
 *   beklentiler ücretten bağımsızdır, AYNEN kaldı. Hesaplanmış vektörler
 *   `vektorler/perps-sk1.json` dosyasında YAZILIDIR (not §7.1); bu süit
 *   yeniden hesaplar ve dosyayla karşılaştırır.
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 */

import { MARKET_BY_ID, MARKETS, SK_UCRET_BPS, type MarketId } from '../../src/features/sk-cekirdek/sk.config'
import { MAINTENANCE_RATE, checkTriggers, closePosition, markPosition, nextTrailAnchor, openPosition, quote } from '../../src/features/sk-piyasa/perps.rules'
import vektorler from './vektorler/perps-sk1.json'

const BTC = MARKET_BY_ID.BTC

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
    expect(q.openFee).toBeCloseTo(10, 9) // 1.000 $ × 10× × 10 bps (prototip 6 bps'te 6)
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

describe('perps · SK_1 tablosu (10 bps, KARAR 3 · h.30 · UCGHJ635)', () => {
  it('tablonun her pazarı açılış ve kapanışta 10 bps alır', () => {
    expect(SK_UCRET_BPS).toBe(10)
    expect(MARKETS.map((m) => m.id)).toEqual(['BTC', 'ETH', 'SOL', 'JUP'])
    for (const m of MARKETS) {
      expect(m.openFeeBps).toBe(10)
      expect(m.closeFeeBps).toBe(10)
    }
  })

  it('vektör dosyası dolu ve her pazar × iki yön kapsanıyor', () => {
    expect(vektorler.vakalar).toHaveLength(MARKETS.length * 2)
  })

  for (const v of vektorler.vakalar) {
    const g = v.girdi
    it(`${g.market} ${g.side} 1.000 $ × 10× @100 → yazılı sayılar`, () => {
      const m = MARKET_BY_ID[g.market as MarketId]
      const side = g.side as 'long' | 'short'
      const q = quote(m, side, g.margin, g.leverage, g.markPrice)
      const p = openPosition({ id: 'v', market: m, side, margin: g.margin, leverage: g.leverage, markPrice: g.markPrice, now: 0, keyboardId: 'kb' })
      const c = closePosition(p, g.closePrice, g.heldMs, 'manual')
      const b = v.beklenen
      const yakin = (gercek: number, beklenen: number) => expect(Math.abs(gercek - beklenen)).toBeLessThan(vektorler.tolerans)
      yakin(q.openFee, b.openFee)
      yakin(q.impactFee, b.impactFee)
      yakin(q.slippageUsd, b.slippageUsd)
      yakin(q.closeFee, b.closeFee)
      yakin(q.collateral, b.collateral)
      yakin(q.entryPrice, b.entryPrice)
      yakin(markPosition(p, g.markPrice, 0).liqPrice, b.liqPrice)
      yakin(c.payout, b.kapanis.payout)
      yakin(c.pnlNet, b.kapanis.pnlNet)
      for (const k of ['open', 'impact', 'slippage', 'borrow', 'close', 'total'] as const) yakin(c.costs[k], b.kapanis.costs[k])
    })
  }

  it('not §7.1: BTC 10× likidasyon 90,41 / 109,57 · 1 saat düz fiyat net −22,12 (6 bps: 90,33 / 109,65 / −14,12)', () => {
    const long = openPosition({ ...base, side: 'long', leverage: 10 })
    const short = openPosition({ ...base, side: 'short', leverage: 10 })
    expect(markPosition(long, 100, 0).liqPrice).toBeCloseTo(90.4085, 4)
    expect(markPosition(short, 100, 0).liqPrice).toBeCloseTo(109.5685, 4)
    expect(closePosition(long, 100, 3_600_000, 'manual').pnlNet).toBeCloseTo(-22.1218, 4)
  })
})
