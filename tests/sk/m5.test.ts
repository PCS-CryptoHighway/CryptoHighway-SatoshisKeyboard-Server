/**
 * m5 — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/m5.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 *
 * ⚠ TAŞINMAYAN VAKA(LAR) — konusu taşınmadığı için ERTELENDİ:
 *   · ranks the player on today’s Arcade profit
 *   · draws bigger crowds to deeper markets and longer rounds
 *   Silinmedi, ertelendi: konusu taşındığı gün vektörü de gelir.
 *   "Test azaldı" ile "kapsam daraldı" aynı şey değildir; hangisi olduğu
 *   burada YAZILI.
 */

import { ARCADE_MARKETS, ARCADE_POOLS, poolScale } from '../../src/features/sk-cekirdek/sk.config'
import { jackpotPools, nextRound, runningRound, settle, streakOf } from '../../src/features/sk-arena/arcade.rules'
import { cryptoMarket, demoMarkets, eventPayout, lineYesCents, normCdf } from '../../src/features/sk-ilerleme/events.rules'
import { nextUsMarketChange, usMarketOpen } from '../../src/features/sk-piyasa/us-market.rules'

const at = (iso: string) => Date.parse(iso)

describe('US exchange hours', () => {
  it('opens weekdays 9:30 to 16:00 in New York, following daylight saving', () => {
    expect(usMarketOpen(at('2026-09-15T14:00:00Z'))).toBe(true)
    expect(usMarketOpen(at('2026-09-15T13:00:00Z'))).toBe(false)
    expect(usMarketOpen(at('2026-09-15T19:59:00Z'))).toBe(true)
    expect(usMarketOpen(at('2026-09-15T20:00:00Z'))).toBe(false)
    expect(usMarketOpen(at('2026-09-19T15:00:00Z'))).toBe(false)
    expect(usMarketOpen(at('2026-12-15T14:00:00Z'))).toBe(false)
    expect(usMarketOpen(at('2026-12-15T14:30:00Z'))).toBe(true)
  })

  it('finds the next bell', () => {
    expect(nextUsMarketChange(at('2026-09-15T13:00:00Z'))).toEqual({ opens: true, at: at('2026-09-15T13:30:00Z') })
    expect(nextUsMarketChange(at('2026-09-15T15:10:00Z'))).toEqual({ opens: false, at: at('2026-09-15T20:00:00Z') })
    expect(nextUsMarketChange(at('2026-09-19T15:00:00Z'))).toEqual({ opens: true, at: at('2026-09-21T13:30:00Z') })
  })
})

describe('Arcade pools and rounds', () => {
  it('runs 22 pools: 1 minute on BTC and SOL, 5 and 15 minutes everywhere', () => {
    expect(ARCADE_POOLS).toHaveLength(22)
    expect(ARCADE_POOLS.filter((p) => p.roundMs === 60_000).map((p) => p.market)).toEqual(['BTC', 'SOL'])
    for (const m of ARCADE_MARKETS) {
      expect(ARCADE_POOLS.some((p) => p.market === m.id && p.roundMs === 300_000)).toBe(true)
      expect(ARCADE_POOLS.some((p) => p.market === m.id && p.roundMs === 900_000)).toBe(true)
    }
  })

  it('lines rounds up on the clock, and the next round locks when the running one closes', () => {
    const now = at('2026-09-15T14:07:31Z')
    const running = runningRound('BTC', 300_000, now)
    const next = nextRound('BTC', 300_000, now)
    expect(running.lockAt).toBe(at('2026-09-15T14:05:00Z'))
    expect(next.lockAt).toBe(running.closeAt)
    expect(next.closeAt).toBe(at('2026-09-15T14:15:00Z'))
  })

  it('reads streaks from the latest results', () => {
    expect(streakOf(['up', 'down', 'up', 'up'])).toEqual({ side: 'up', count: 2 })
    expect(streakOf([])).toBeNull()
  })

  it('turns a forced jackpot into a win on the smaller side', () => {
    const pools = jackpotPools({ up: 700, down: 300 }, 'up')
    expect(pools.up + pools.down).toBeCloseTo(1_000)
    expect(pools.up).toBeLessThan(pools.down)
    expect(settle(pools, 'up', 10, 100, 101)).toMatchObject({ outcome: 'win', jackpot: true })
  })

})

describe('event markets', () => {
  it('prices a line with the normal distribution', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 3)
    expect(normCdf(1.96)).toBeCloseTo(0.975, 3)
    expect(lineYesCents(110, 100, 3_600_000, 0.01)).toBe(99)
    expect(lineYesCents(100, 101, 3_600_000, 0.01)).toBeLessThan(lineYesCents(100.5, 101, 3_600_000, 0.01))
    expect(lineYesCents(99, 100, 0, 0.01)).toBe(1)
  })

  it('lists a crypto line just above the price, closing on a full hour', () => {
    const now = at('2026-09-15T14:07:31Z')
    const m = cryptoMarket('BTCUSDT', 76_123, now)
    expect(m.line?.price).toBe(76_250)
    expect(m.closesAt).toBe(at('2026-09-15T16:00:00Z'))
    expect(cryptoMarket('BTCUSDT', 76_200, now + 60_000).id).toBe(m.id)
  })

  it('keeps the day’s demo events stable and in the future', () => {
    const now = at('2026-09-15T14:07:31Z')
    const a = demoMarkets('seed', now)
    expect(a).toHaveLength(3)
    expect(demoMarkets('seed', now + 60_000).map((m) => m.id)).toEqual(a.map((m) => m.id))
    for (const m of a) expect(m.closesAt).toBeGreaterThan(now)
  })

  it('pays $1 a share to the right side only', () => {
    expect(eventPayout(25, 'yes', true)).toBe(25)
    expect(eventPayout(25, 'no', true)).toBe(0)
    expect(eventPayout(10, 'no', false)).toBe(10)
  })
})
