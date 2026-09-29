/**
 * trial — rehberden replay, prototipin 4 vektörü (M2 · S2-d, 2026-09-28)
 *
 * Kaynak: `sk-prototype/tests/trial.test.ts` (4 it; prototipte mağaza
 * üzerinde, burada saf karar `deneme.rules.ts`). Koşucu vitest → jest.
 *
 * ═══ PROTOTİPTEN AYRILAN (gerekçe `deneme.rules.ts` başlığı, M2 §2.9/§4.4) ═
 *  1. Replay günde BİR (toplam) — prototipte kademe başına birdi: aynı gün
 *     ikinci kademe de `used`.
 *  2. Sunum panelinin "zorla replay"i 2.0'da yok; vektör aynı kuralın
 *     sunucudaki karşılığını ölçer: canlı deneme varken replay `busy` ve
 *     günlük hakkı YEMEZ.
 *  3. "needs a wallet" aynen (`no-wallet` → uçta 409 ACCOUNT_REQUIRED).
 *  4. Rehber her deneme klavyesi için bir satır taşır — aynen.
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ.
 */

import { DEMO } from '../../src/features/sk-cekirdek/sk.config'
import { replayBitisi, replayKarari, utcGun, type ReplayDurumu } from '../../src/features/sk-ilerleme/deneme.rules'
import { visiblePath } from '../../src/features/sk-ilerleme/trial.rules'

const T0 = Date.parse('2026-09-15T12:03:20Z')
const DAY = 24 * 60 * 60_000
// "Long after the first 30 minutes": deneme T0'dan bir saat önce başladı ve bitti.
const bitmis: ReplayDurumu = { bagli: true, trialStartedAt: T0 - 60 * 60_000, canliDenemeVar: false, trialReplayDay: null }

describe('trial replays from the guide', () => {
  it('lends a trial keyboard back for five minutes, once a day', () => {
    expect(replayKarari(bitmis, 'ancient', T0)).toBe('ok')
    expect(replayBitisi(T0)).toBe(T0 + DEMO.trial.replayMs)

    // One trial keyboard at a time.
    const canli = { ...bitmis, canliDenemeVar: true, trialReplayDay: utcGun(T0) }
    expect(replayKarari(canli, 'legendary', T0 + 1_000)).toBe('busy')

    // Five minutes later it is gone; the same day is spent — for every tier.
    const sonra = { ...canli, canliDenemeVar: false }
    expect(replayKarari(sonra, 'ancient', T0 + DEMO.trial.replayMs)).toBe('used')
    expect(replayKarari(sonra, 'legendary', T0 + DEMO.trial.replayMs)).toBe('used')

    // Tomorrow the guide lends one again.
    expect(replayKarari(sonra, 'ancient', T0 + DAY)).toBe('ok')
  })

  it('a live trial blocks a replay and does not spend the day', () => {
    const ilk30 = { ...bitmis, trialStartedAt: T0 - 5 * 60_000, canliDenemeVar: true }
    expect(replayKarari(ilk30, 'paragon', T0)).toBe('busy')
    // İlk 30 dakikanın sonu satır EMBER olmadan önce gelse de saat karar verir.
    expect(replayKarari({ ...ilk30, canliDenemeVar: false }, 'paragon', T0)).toBe('busy')
    expect(ilk30.trialReplayDay).toBeNull()
    expect(replayKarari({ ...ilk30, canliDenemeVar: false }, 'paragon', T0 + 26 * 60_000)).toBe('ok')
  })

  it('needs a wallet, like everything else that is kept', () => {
    expect(replayKarari({ ...bitmis, bagli: false }, 'ancient', T0)).toBe('no-wallet')
    expect(replayKarari({ ...bitmis, trialStartedAt: null }, 'ancient', T0)).toBe('not-started')
    expect(replayKarari(bitmis, 'standard', T0)).toBe('unknown-tier')
  })

  it('keeps a row in the guide for every trial keyboard', () => {
    expect(visiblePath().flatMap((s) => (s.replay ? [s.replay] : []))).toEqual(['paragon', 'ancient', 'legendary'])
  })
})
