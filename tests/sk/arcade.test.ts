/**
 * arcade — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/arcade.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 */

import { crowdPools, makeRound, payoutMultiple, settle, withStake } from '../../src/features/sk-arena/arcade.rules'

describe('arcade rounds', () => {
  it('pays winners from the shared pool in proportion to their stake', () => {
    const pools = { up: 100, down: 300 }
    expect(payoutMultiple(pools, 'up')).toBe(4)
    const win = settle(pools, 'up', 50, 100, 101)
    expect(win).toMatchObject({ outcome: 'win', winningSide: 'up', payout: 200, profit: 150, jackpot: true })
  })

  it('hands out exactly the whole pool to the winning side', () => {
    const stakes = [30, 50, 20]
    const pools = { up: 100, down: 400 }
    const paid = stakes.reduce((sum, s) => sum + settle(pools, 'up', s, 1, 2).payout, 0)
    expect(paid).toBeCloseTo(500, 9)
  })

  it('loses the stake on the wrong side and refunds a tie', () => {
    expect(settle({ up: 10, down: 10 }, 'down', 10, 100, 101)).toMatchObject({ outcome: 'loss', payout: 0, profit: -10 })
    expect(settle({ up: 10, down: 10 }, 'down', 10, 100, 100)).toMatchObject({ outcome: 'refund', payout: 10, profit: 0 })
  })

  it('freezes the crowd pools at the lock', () => {
    const round = makeRound('BTC', 120_000, 60_000)
    const atLock = crowdPools('seed', round, round.lockAt)
    expect(crowdPools('seed', round, round.lockAt + 30_000)).toEqual(atLock)
    const mine = withStake(atLock, 'down', 100)
    expect(mine.down - atLock.down).toBe(100)
  })
})
