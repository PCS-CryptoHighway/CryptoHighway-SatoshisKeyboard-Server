/**
 * keyboard — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/keyboard.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 */

import { KEYS_STEPS, TIERS, TOTAL_LEVELS, batteryCost, keyboardName, leverageOf } from '../../src/features/sk-klavye/keyboard.rules'

describe('keyboard ladder', () => {
  it('has 2,490 levels from 1x to 250x', () => {
    expect(TOTAL_LEVELS).toBe(2490)
    expect(Math.round((250 - 1) / 0.1)).toBe(TOTAL_LEVELS)
  })

  it('has 2,486 KEYS steps from the Paragon transformation to the PAL transformation', () => {
    expect(KEYS_STEPS).toBe(2486)
  })

  it('ends each band where the next one begins', () => {
    for (let i = 0; i < TIERS.length - 1; i++) {
      expect(leverageOf(TIERS[i].id, TIERS[i].levels)).toBe(TIERS[i + 1].from)
    }
  })

  it('matches the design doc examples', () => {
    expect(leverageOf('standard', 3)).toBe(1.3)
    expect(leverageOf('paragon', 30)).toBe(5)
    expect(leverageOf('ancient', 1)).toBe(10.1)
    expect(leverageOf('pal', 0)).toBe(250)
    expect(keyboardName('paragon', 12)).toBe("Satoshi's Keyboard Paragon +12")
  })

  it('prices a Play battery in gold and a Craft battery in gold and H2O', () => {
    expect(batteryCost('play', 250)).toEqual({ gold: 250, h2o: 0 })
    expect(batteryCost('craft', 250)).toEqual({ gold: 250, h2o: 250 })
  })
})
