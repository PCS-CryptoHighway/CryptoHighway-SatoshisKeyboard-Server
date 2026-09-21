/**
 * dice — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/dice.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 */

import { commitSeed, rollBps, verifyRoll } from '../../src/features/sk-klavye/dice.rules'

describe('verifiable dice', () => {
  it('gives the same roll for the same seeds and nonce', () => {
    expect(rollBps('server', 'player', 1)).toBe(rollBps('server', 'player', 1))
    expect(rollBps('server', 'player', 1)).not.toBe(rollBps('server', 'player', 2))
  })

  it('verifies an honest roll and rejects a changed seed or result', () => {
    const { serverSeed, hash } = commitSeed('a1b2c3')
    const bps = rollBps(serverSeed, 'my-seed', 7)
    expect(verifyRoll({ serverSeed, hash, clientSeed: 'my-seed', nonce: 7, bps })).toBe(true)
    expect(verifyRoll({ serverSeed: 'other', hash, clientSeed: 'my-seed', nonce: 7, bps })).toBe(false)
    expect(verifyRoll({ serverSeed, hash, clientSeed: 'my-seed', nonce: 7, bps: (bps + 1) % 10_000 })).toBe(false)
  })

  it('spreads rolls evenly across 0 to 9,999', () => {
    let sum = 0
    let min = 10_000
    let max = -1
    for (let i = 0; i < 4_000; i++) {
      const r = rollBps('spread', 'seed', i)
      sum += r
      min = Math.min(min, r)
      max = Math.max(max, r)
    }
    expect(sum / 4_000).toBeGreaterThan(4_700)
    expect(sum / 4_000).toBeLessThan(5_300)
    expect(min).toBeGreaterThanOrEqual(0)
    expect(max).toBeLessThan(10_000)
  })
})
