/**
 * growth — prototipin m4 vektörleri + ilerleme kataloğu (M2 · S2-d, 2026-09-28)
 *
 * Kaynak: `sk-prototype/tests/m4.test.ts` (16 it). Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest).
 *
 * ═══ 16 = 14 m4 + 2 katalog ══════════════════════════════════════════════
 *  · m4'ün 14'ü taşındı. Council'ın iki vektörü prototipte `palOwners(SEED)`
 *    UYDURMA sahip listesiyle koşuyordu; sunucu o üreticiyi taşımaz ("her şey
 *    gerçek") — `council`/`playerSeat` saf olduğu için vektör elle yazılmış
 *    bir sahip listesinde koşar, beklenen özellik AYNEN.
 *  · TAŞINMAYAN 2 (bilerek): `worldKeepers` (uydurma koruyucu zinciri) ve
 *    `seatChanges` (uydurma sahiplerin kırılma günleri) — sunucuda yoklar.
 *  · Mimari notun istediği iki katalog vektörü (§7: quests, FIRST_WEEK).
 *
 * Ek: oyuncu dizeleri nöbeti (S2-f bulgusu, T18/D8) — `QUESTS` ve
 * `TRIAL_PATH` EN+TR.
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ.
 */

import { DEMO, KEY_PER_KEYS, MODULE_BUILT } from '../../src/features/sk-cekirdek/sk.config'
import { COUNCIL_SEATS, council, playerSeat, voteWeek, voteWeightKey, type PalOwner } from '../../src/features/sk-topluluk/community.rules'
import { FIRST_WEEK, QUESTS, giftCode, inviteCode, inviteStage, nextMilestone, profitableDayRun, streakGold, type QuestSnapshot } from '../../src/features/sk-ilerleme/growth.rules'
import { GOREV_TR, HAFTA_TR, YOL_TR } from '../../src/features/sk-ilerleme/ilerleme.metin.tr'
import { SON_GUN_SAYISI, gunTablosu, haftaDurumu } from '../../src/features/sk-ilerleme/gunler.rules'
import { leverageOf } from '../../src/features/sk-klavye/keyboard.rules'
import { LEGEND_PRICE_KEY, PROTECTION_KEY, protectionFor } from '../../src/features/sk-topluluk/legend.rules'
import { TRIAL_PATH, TRIAL_UNLOCKS, trialPhase, visiblePath } from '../../src/features/sk-ilerleme/trial.rules'

const NOW = Date.parse('2026-09-15T14:00:00Z')
const MIN = 60_000

describe('first 30 minutes', () => {
  it('unlocks Paragon at 0, Ancient at 10 and Legendary at 20, then ends at 30', () => {
    expect(trialPhase(NOW, NOW)!.unlocked.map((u) => u.tier)).toEqual(['paragon'])
    expect(trialPhase(NOW, NOW + 10 * MIN)!.unlocked.map((u) => u.tier)).toEqual(['paragon', 'ancient'])
    expect(trialPhase(NOW, NOW + 20 * MIN)!.next).toBeNull()
    expect(trialPhase(NOW, NOW + 29.6 * MIN)!.ending).toBe(true)
    expect(trialPhase(NOW, NOW + 30 * MIN)!.ended).toBe(true)
    expect(trialPhase(null, NOW)).toBeNull()
  })

  it('lends each trial keyboard at the top of its band', () => {
    expect(TRIAL_UNLOCKS.map((u) => leverageOf(u.tier, u.plus))).toEqual([5, 25, 50])
  })

  it('shows only the steps whose module is in this build', () => {
    const visible = new Set(visiblePath().map((s) => s.id))
    for (const step of TRIAL_PATH) expect(visible.has(step.id)).toBe(MODULE_BUILT[step.module])
  })
})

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
})

describe('design council', () => {
  // Elle yazılmış sahip listesi (prototipin `palOwners` üreticisi sunucuda yok).
  const owners: PalOwner[] = Array.from({ length: 30 }, (_, i) => ({
    handle: `owner-${String(i).padStart(2, '0')}`,
    streak: (i * 37) % 200,
    lastBreakDay: 0,
    forgeKeys: 0,
  }))

  it('seats the 21 longest unbroken streaks', () => {
    const { seats, waitlist } = council(owners)
    expect(seats).toHaveLength(COUNCIL_SEATS)
    expect(seats.every((s) => s.streak > 0)).toBe(true)
    for (let i = 1; i < seats.length; i++) expect(seats[i - 1]!.streak).toBeGreaterThanOrEqual(seats[i]!.streak)
    for (const w of waitlist) expect(w.streak).toBeLessThanOrEqual(seats[COUNCIL_SEATS - 1]!.streak)
  })

  it('needs a PAL and an unbroken streak', () => {
    expect(playerSeat(owners, false, 500).eligible).toBe(false)
    expect(playerSeat(owners, true, 0).eligible).toBe(false)
    expect(playerSeat(owners, true, 100_000)).toMatchObject({ eligible: true, rank: 1, seated: true })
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

describe('streak, quests and invites', () => {
  it('pays more gold as the streak grows, up to the cap', () => {
    expect(streakGold(0)).toBe(0)
    expect(streakGold(1)).toBe(DEMO.streak.baseGold)
    expect(streakGold(2)).toBe(DEMO.streak.baseGold + DEMO.streak.stepGold)
    expect(streakGold(1_000)).toBe(DEMO.streak.capGold)
  })

  it('names the next milestone', () => {
    expect(nextMilestone(0)?.day).toBe(7)
    expect(nextMilestone(7)?.day).toBe(30)
    expect(nextMilestone(100)).toBeNull()
  })

  it('counts profitable days in a row', () => {
    const base = Date.parse('2026-09-01T12:00:00Z')
    const t = (day: number, pnlNet: number, waived = false) => ({ closedAt: base + day * 86_400_000, pnlNet, waived })
    expect(profitableDayRun([t(0, 5), t(1, 2), t(1, -1), t(2, 3), t(4, 9)])).toBe(3)
    expect(profitableDayRun([t(0, 5), t(1, -2), t(2, 3)])).toBe(1)
    expect(profitableDayRun([t(0, 5, true), t(1, 5), t(2, 5)])).toBe(2)
  })

  it('rewards an invite only once the friend plays', () => {
    expect(inviteStage(NOW, NOW + 1_000)).toBe('sent')
    expect(inviteStage(NOW, NOW + DEMO.invite.joinAfterMs)).toBe('joined')
    expect(inviteStage(NOW, NOW + DEMO.invite.playAfterMs)).toBe('playing')
  })

  it('makes stable codes', () => {
    expect(giftCode('a')).toHaveLength(16)
    expect(giftCode('a')).toBe(giftCode('a'))
    expect(giftCode('a')).not.toBe(giftCode('b'))
    expect(inviteCode('address')).toHaveLength(8)
  })
})

describe('catalog (M2 §7)', () => {
  const bos: QuestSnapshot = { closedTrades: 0, profitableDayRun: 0, forges: 0, packs: 0, craftTrades: 0, streakDays: 0, rewards: 0 }

  it('six quests, gold 30 to 120, each counts its own counter', () => {
    expect(QUESTS.map((q) => [q.id, q.goal, q.gold])).toEqual([
      ['close-10', 10, 60],
      ['three-green-days', 3, 120],
      ['first-forge', 1, 40],
      ['first-pack', 1, 30],
      ['craft-taste', 1, 50],
      ['streak-3', 3, 45],
    ])
    const alan: Record<string, keyof QuestSnapshot> = {
      'close-10': 'closedTrades',
      'three-green-days': 'profitableDayRun',
      'first-forge': 'forges',
      'first-pack': 'packs',
      'craft-taste': 'craftTrades',
      'streak-3': 'streakDays',
    }
    for (const q of QUESTS) {
      expect(q.value(bos)).toBe(0)
      expect(q.value({ ...bos, [alan[q.id]!]: 7 })).toBe(7)
    }
  })

  it('first week: one new system a day', () => {
    expect(FIRST_WEEK.map((d) => [d.day, d.title])).toEqual([[1, 'First position'], [2, 'Quantum Reforge'], [3, 'Ranked'], [4, 'Leaderboard reward']])
    expect(FIRST_WEEK.every((d) => !d.done(bos))).toBe(true)
    expect(FIRST_WEEK.map((d) => d.done({ ...bos, closedTrades: 1, forges: 1 }))).toEqual([true, true, false, false])
  })

  // sk-streak-gunler (K4): sayacı bu sunucuda olmayan sistem "bilinmiyor" döner, false değil.
  it('first week on the server: done, not done, or unknown counter', () => {
    const yok = new Set<keyof QuestSnapshot>(['craftTrades'])
    expect(haftaDurumu(bos, yok).map((w) => [w.day, w.id, w.done])).toEqual([[1, 'week-1', false], [2, 'week-2', false], [3, 'week-3', null], [4, 'week-4', false]])
    expect(haftaDurumu({ ...bos, closedTrades: 2, rewards: 1 }, yok).map((w) => w.done)).toEqual([true, false, null, true])
    expect(haftaDurumu({ ...bos, craftTrades: 1 }, new Set()).map((w) => w.done)).toEqual([false, false, true, false])
    expect(haftaDurumu(bos, yok).map((w) => w.title)).toEqual(FIRST_WEEK.map((d) => d.title))
  })
})

// sk-streak-gunler (K1–K3): 28 gün — defter satırı ya da sayaç penceresi `true`, kapsamda boş gün `false`,
// kapsam öncesi `null` (ölçülemedi). Hiçbir kutu istemcide türetilmez.
describe('last 28 days', () => {
  const GUN = 86_400_000
  const now = Date.parse('2026-10-08T15:00:00Z')
  const bugun = Math.floor(now / GUN)
  const anahtar = (gun: number) => new Date(gun * GUN).toISOString().slice(0, 10)

  it('28 entries, oldest first, ending today', () => {
    const t = gunTablosu({ now, currentStreak: 0, lastActiveDate: null, alive: false, kayitliGunler: [], kapsamBaslangici: null })
    expect(SON_GUN_SAYISI).toBe(28)
    expect(t).toHaveLength(28)
    expect(t[0]!.day).toBe(anahtar(bugun - 27))
    expect(t[27]!.day).toBe('2026-10-08')
    expect(t.every((d) => d.kept === null)).toBe(true) // defter yok, pencere yok → hepsi ölçülemedi
  })

  it('ledger rows are kept; covered empty days are missed; days before the ledger are unknown', () => {
    const t = gunTablosu({ now, currentStreak: 0, lastActiveDate: null, alive: false, kayitliGunler: [bugun - 1, bugun - 3], kapsamBaslangici: bugun - 3 })
    expect(t.slice(23).map((d) => d.kept)).toEqual([null, true, false, true, false]) // -4 · -3 · -2 · -1 · bugün
    expect(t.slice(0, 24).every((d) => d.kept === null)).toBe(true)
  })

  it('the live counter window counts as kept even before the ledger; a broken streak gives no window', () => {
    // Dün biten 3 günlük canlı seri: -3 · -2 · -1 true; bugün kapsamda ve boş → false.
    const canli = gunTablosu({ now, currentStreak: 3, lastActiveDate: now - GUN, alive: true, kayitliGunler: [], kapsamBaslangici: bugun })
    expect(canli.slice(23).map((d) => d.kept)).toEqual([null, true, true, true, false])
    // Bugün sayılmış 2 günlük seri: -1 · bugün.
    const bugunku = gunTablosu({ now, currentStreak: 2, lastActiveDate: now, alive: true, kayitliGunler: [bugun], kapsamBaslangici: bugun })
    expect(bugunku.slice(25).map((d) => d.kept)).toEqual([null, true, true])
    // Kırık seri (sayaç 0 okunur): pencere yok.
    const kirik = gunTablosu({ now, currentStreak: 0, lastActiveDate: now - 3 * GUN, alive: false, kayitliGunler: [], kapsamBaslangici: bugun - 1 })
    expect(kirik.every((d) => d.kept !== true)).toBe(true)
    expect(kirik.slice(26).map((d) => d.kept)).toEqual([false, false])
    // 40 günlük seri: 28 kutunun hepsi true.
    const uzun = gunTablosu({ now, currentStreak: 40, lastActiveDate: now, alive: true, kayitliGunler: [], kapsamBaslangici: null })
    expect(uzun.every((d) => d.kept === true)).toBe(true)
  })
})

// ── Oyuncu dizeleri (S2-f bulgusu): T18 · D8 · S2-f adı, EN + TR ────────────
const EN_GOREV = QUESTS.map((q) => ({ id: q.id, title: q.title, body: q.body }))
const EN_YOL = TRIAL_PATH.map((s) => ({ id: s.id, title: s.title, body: s.body }))
const EN_HAFTA = FIRST_WEEK.map((d) => ({ id: `week-${d.day}`, title: d.title, body: '' }))
const sayilar = (s: string) => (s.match(/\d+/g) ?? []).join(',')
/** Yasak: mekaniğin adı olarak "forge" (Quantum Reforge serbest), KEYS, AI komutu, ücretsiz paket, Craft adı. */
const YASAK = [/(?<!Re)forge/i, /\bKEYS\b/, /\bAI\b/, /\bfree\b/i, /ücretsiz/i, /\bCraft\b/]

describe('oyuncu dizeleri (T18 · D8)', () => {
  it('EN: görev ve yol metinlerinde yasak kelime 0', () => {
    const bulunan = [...EN_GOREV, ...EN_YOL, ...EN_HAFTA].flatMap((m) =>
      YASAK.filter((re) => re.test(`${m.title} ${m.body}`)).map((re) => `${m.id}: ${re}`),
    )
    expect(bulunan).toEqual([])
  })

  it('TR: her kimliğin karşılığı var, yasak kelime 0, sayılar EN ile aynı', () => {
    for (const [tablo, en] of [[GOREV_TR, EN_GOREV], [YOL_TR, EN_YOL], [HAFTA_TR, EN_HAFTA]] as const) {
      expect(Object.keys(tablo).sort()).toEqual(en.map((m) => m.id).sort())
      for (const m of en) {
        const tr = tablo[m.id]!
        expect(YASAK.filter((re) => re.test(`${tr.title} ${tr.body}`)).map(String)).toEqual([])
        expect(sayilar(`${tr.title} ${tr.body}`)).toBe(sayilar(`${m.title} ${m.body}`))
      }
    }
  })
})
