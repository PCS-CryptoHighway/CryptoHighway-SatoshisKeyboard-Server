/**
 * m4 — prototipin efsane · konsey · oy vektörleri (M3 · S3-B, 2026-09-28).
 *
 * Kaynak: `sk-prototype/tests/m4.test.ts` › "Satoshi’s Keyboard" (3) ·
 * "design council" (3) · "player vote" (2) = **8 vektör**. Beklenen değerler
 * DEĞİŞTİRİLMEDİ. Değişen tek şey GİRDİ: prototip tohumdan dünya üretiyordu
 * (`worldKeepers(seed)` · `palOwners(seed)` · `seatChanges(seed)`); 2.0'da
 * kalabalık yok, o yüzden aynı özellikler FİKSTÜR oyuncularla ölçülür —
 * burada saf veriyle, `sk-efsane.test.ts` G-vakalarında gerçek hesaplarla.
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ (kural dosyaları saf).
 *
 * ⚠ TAŞINMAYAN VAKA(LAR) — bu dilimin konusu değil:
 *   · first 30 minutes (trial) · streak, quests and invites → M2 / S4-E.
 */

import { KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config'
import { COUNCIL_SEATS, council, playerSeat, voteWeek, voteWeightKey, type PalOwner } from '../../src/features/sk-topluluk/community.rules'
import { LEGEND_PRICE_KEY, PROTECTION_KEY, protectionFor } from '../../src/features/sk-topluluk/legend.rules'
import { DAY_MS } from '../../src/features/sk-topluluk/competition.rules'
import {
  chainIntact,
  claimCheck,
  councilSeats,
  liveStreak,
  seasonWindow,
  SEASON_DAYS,
  seatHandovers,
  tallyVotes,
} from '../../src/features/sk-efsane/efsane.rules'

const NOW = Date.parse('2026-09-15T14:00:00Z')

/** Fikstür: 25 PAL sahibi, seriler elle yazıldı (tohum yok). */
const OWNERS: PalOwner[] = Array.from({ length: 25 }, (_, i) => ({
  handle: `fixture_${String(i + 1).padStart(2, '0')}`,
  streak: 300 - i * 7,
  lastBreakDay: 0,
  forgeKeys: 0,
}))

describe('Satoshi’s Keyboard', () => {
  it('costs 21,000,000 key, which is 0.21 KEYS', () => {
    expect(LEGEND_PRICE_KEY).toBe(21_000_000)
    expect(LEGEND_PRICE_KEY / KEY_PER_KEYS).toBe(0.21)
  })

  it('pays the 1 KEYS shield only out of a Craft reward', () => {
    expect(protectionFor(0)).toEqual({ protected: false, feeKey: 0 })
    expect(protectionFor(5 * KEY_PER_KEYS)).toEqual({ protected: true, feeKey: PROTECTION_KEY })
    expect(protectionFor(30_000_000)).toEqual({ protected: true, feeKey: 30_000_000 })
  })

  it('keeps an unbroken chain of keepers with one current keeper', () => {
    const t = (d: number) => NOW - d * DAY_MS
    const zincir = [
      { no: 1, since: t(90), until: t(40) },
      { no: 2, since: t(40), until: t(3) },
      { no: 3, since: t(3), until: null },
    ]
    expect(chainIntact(zincir)).toBe(true)
    expect(chainIntact([])).toBe(true) // boş taht: kayıt yok, bütünlük bozulmaz
    // iki güncel bekçi · delik · numara atlaması → bozuk
    expect(chainIntact([{ ...zincir[0]!, until: null }, zincir[1]!, zincir[2]!])).toBe(false)
    expect(chainIntact([zincir[0]!, { ...zincir[1]!, since: t(39) }, zincir[2]!])).toBe(false)
    expect(chainIntact([zincir[0]!, { ...zincir[2]!, no: 3 }])).toBe(false)
  })
})

describe('design council', () => {
  it('seats the 21 longest unbroken streaks', () => {
    const { seats, waitlist } = council(OWNERS)
    expect(seats).toHaveLength(COUNCIL_SEATS)
    expect(seats.every((s) => s.streak > 0)).toBe(true)
    for (let i = 1; i < seats.length; i++) expect(seats[i - 1]!.streak).toBeGreaterThanOrEqual(seats[i]!.streak)
    for (const w of waitlist) expect(w.streak).toBeLessThanOrEqual(seats[COUNCIL_SEATS - 1]!.streak)
  })

  it('passes a seat on the day its streak breaks', () => {
    const dun = council(OWNERS).seats.map((s) => ({ seat: s.seat, handle: s.handle, streak: s.streak }))
    // 3. koltuktaki sahibin serisi bugün kırıldı (0)
    const bugunSahipler = OWNERS.map((o) => (o.handle === 'fixture_03' ? { ...o, streak: 0 } : o))
    const bugun = council(bugunSahipler).seats.map((s) => ({ seat: s.seat, handle: s.handle, streak: s.streak }))
    const changes = seatHandovers(dun, bugun)
    expect(changes.length).toBeGreaterThan(0)
    for (const c of changes) {
      const seated = bugun.map((s) => s.handle)
      expect(seated).not.toContain(c.lost)
      expect(seated).toContain(c.to)
    }
    expect(changes).toEqual([{ seat: 3, lost: 'fixture_03', to: 'fixture_22', toStreak: 300 - 21 * 7 }])
  })

  it('needs a PAL and an unbroken streak', () => {
    expect(playerSeat(OWNERS, false, 500).eligible).toBe(false)
    expect(playerSeat(OWNERS, true, 0).eligible).toBe(false)
    expect(playerSeat(OWNERS, true, 100_000)).toMatchObject({ eligible: true, rank: 1, seated: true })
  })
})

describe('player vote', () => {
  it('runs Monday to Monday at 00:00 UTC', () => {
    const week = voteWeek(NOW)
    expect(new Date(week.opensAt).getUTCDay()).toBe(1)
    expect(new Date(week.opensAt).toISOString().slice(11)).toBe('00:00:00.000Z')
    expect(week.endsAt - week.opensAt).toBe(7 * 86_400_000)
    expect(week.opensAt).toBeLessThanOrEqual(NOW)
    expect(week.endsAt).toBeGreaterThan(NOW)
  })

  it('weighs forge KEYS and locked KEYS one to one', () => {
    expect(voteWeightKey(3 * KEY_PER_KEYS, 2 * KEY_PER_KEYS)).toBe(5 * KEY_PER_KEYS)
    expect(voteWeightKey(0, 0)).toBe(0)
  })
})

// ── Servisin saf adımları (2.0'a özgü; prototipte karşılığı yok) ────────────

describe('efsane.rules', () => {
  it('counts a streak as live only if the last action was today or yesterday', () => {
    expect(liveStreak(12, NOW, NOW)).toBe(12)
    expect(liveStreak(12, NOW - DAY_MS, NOW)).toBe(12)
    expect(liveStreak(12, NOW - 2 * DAY_MS, NOW)).toBe(0)
    expect(liveStreak(12, null, NOW)).toBe(0)
    expect(liveStreak(0, NOW, NOW)).toBe(0)
  })

  it('leaves missing seats empty instead of inventing members', () => {
    const r = councilSeats(OWNERS.slice(0, 4))
    expect(r.seats).toHaveLength(COUNCIL_SEATS)
    expect(r.filled).toBe(4)
    expect(r.seats.slice(4).every((s) => 'empty' in s)).toBe(true)
    expect(councilSeats([]).filled).toBe(0)
  })

  it('tallies real ballots; a top tie has no winner; no ballots, no winner', () => {
    const k = ['a', 'b', 'c']
    const t = tallyVotes(k, [{ optionKey: 'a', weightKey: 5 }, { optionKey: 'b', weightKey: 3 }, { optionKey: 'a', weightKey: 1 }])
    expect(t).toMatchObject({ totalWeightKey: 9, voters: 3, winner: 'a', tie: false })
    expect(t.options.find((o) => o.key === 'a')).toEqual({ key: 'a', weightKey: 6, voters: 2 })
    expect(tallyVotes(k, [{ optionKey: 'a', weightKey: 4 }, { optionKey: 'c', weightKey: 4 }])).toMatchObject({ winner: null, tie: true })
    expect(tallyVotes(k, [])).toMatchObject({ winner: null, tie: false, voters: 0 })
  })

  it('opens a season at UTC midnight and runs the configured length', () => {
    expect(SEASON_DAYS).toBe(60)
    const w = seasonWindow(NOW)
    expect(new Date(w.from).toISOString()).toBe('2026-09-15T00:00:00.000Z')
    expect(w.to - w.from).toBe(60 * DAY_MS)
  })

  it('keeps the claim closed while KEYS are not in the game', () => {
    const acik = { isKeeper: false, walletConnected: true, hasPal: true, keyUnits: LEGEND_PRICE_KEY, keeperShielded: false }
    expect(claimCheck(acik).block).toBeNull()
    expect(claimCheck({ ...acik, keyUnits: null }).block).toBe('NO_KEYS')
    expect(claimCheck({ ...acik, keyUnits: LEGEND_PRICE_KEY - 1 }).block).toBe('NO_KEYS')
    expect(claimCheck({ ...acik, hasPal: null }).block).toBe('NOT_PAL_OWNER')
    expect(claimCheck({ ...acik, keeperShielded: true }).block).toBe('KEEPER_PROTECTED')
    expect(claimCheck({ ...acik, walletConnected: false }).block).toBe('WALLET_REQUIRED')
    expect(claimCheck({ ...acik, isKeeper: true }).block).toBe('ALREADY_KEEPER')
  })
})
