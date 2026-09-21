/**
 * core — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/core.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 *
 * ⚠ TAŞINMAYAN VAKA(LAR) — konusu taşınmadığı için ERTELENDİ:
 *   · renders design-doc numbers in en-US
 *   · signs and minus sign
 *   · speeds up and jumps
 *   Silinmedi, ertelendi: konusu taşındığı gün vektörü de gelir.
 *   "Test azaldı" ile "kapsam daraldı" aynı şey değildir; hangisi olduğu
 *   burada YAZILI.
 */

import { createRng } from '../../src/features/sk-cekirdek/rng.rules'
import { hmacSha256Hex, sha256Hex } from '../../src/features/sk-cekirdek/sha256.rules'

describe('rng', () => {
  it('is deterministic for the same seed', () => {
    const a = createRng('world:bots')
    const b = createRng('world:bots')
    const seqA = Array.from({ length: 20 }, () => a.next())
    const seqB = Array.from({ length: 20 }, () => b.next())
    expect(seqA).toEqual(seqB)
  })

  it('differs for different seeds and stays in [0, 1)', () => {
    const a = createRng('world:a')
    const b = createRng('world:b')
    const va = Array.from({ length: 1000 }, () => a.next())
    const vb = Array.from({ length: 1000 }, () => b.next())
    expect(va).not.toEqual(vb)
    for (const v of va) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('int covers the inclusive range', () => {
    const r = createRng('int')
    const seen = new Set<number>()
    for (let i = 0; i < 500; i++) seen.add(r.int(1, 6))
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('format', () => {
})

describe('sha256', () => {
  it('matches known vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(sha256Hex('a'.repeat(1000))).toBe('41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3')
  })

  it('matches the RFC 4231 HMAC vector', () => {
    expect(hmacSha256Hex('Jefe', 'what do ya want for nothing?')).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    )
  })
})

describe('clock', () => {
})
