/**
 * forge — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/forge.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 *
 * ⚠ TEK METİN DEĞİŞİKLİĞİ (M2 · S2-b, 2026-09-28): "caps items by the
 *   Master" vakasının beklenen dizesi 'Forge the Master first' →
 *   'Reforge the Master first' — T18 (Reader 2026-09-07, mühürlü) "Onun ismi
 *   Quantum Reforge". Sayı ve kural değişmedi. +2 vektör (not §7.1: forge
 *   9 → 11): capProblem adı/kodları EN+TR · keysForFullCurve kapalı form.
 *   Sunucu önizlemesinin sırası (`sk-forge/engel.rules.ts`) ayrı describe'da.
 *
 * ⚠ TAŞINMAYAN VAKA(LAR) — konusu taşınmadığı için:
 *   · prices the mint in H2O from the SOL price
 *   · derives a stable demo mint address
 *   Bunlar silinmedi, ERTELENDİ: konuları taşındığı gün vektörleri de
 *   gelir. "Test azaldı" ile "kapsam daraldı" aynı şey değildir; hangisi
 *   olduğu burada YAZILI.
 */

import { DEMO } from '../../src/features/sk-cekirdek/sk.config'
import { KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config'
import {
  STANDARD_STEPS,
  TOTAL_STEPS,
  calibrateKeysFirst,
  capProblem,
  chanceBps,
  globalLevel,
  keysForFullCurve,
  nextStep,
  stepCost,
  type ForgeParams,
} from '../../src/features/sk-klavye/forge.rules'
import { TIERS, type Tier } from '../../src/features/sk-klavye/keyboard.rules'
import { FORGE_PARAMS, engelMetni, keysKaynakSatiri, masterEngeli, onizle, type EngelKodu, type OnizlemeGirdisi } from '../../src/features/sk-forge/engel.rules'
import { BUYBACK_RATE, PACKS, buybackAmount, pickCosmetic, pickOdds } from '../../src/features/sk-klavye/packs.rules'

const f = DEMO.forge
const params: ForgeParams = {
  keysFirst: calibrateKeysFirst(f.targetDaysToPal, f.topTwoDailyKeys, f.keysRatio),
  keysRatio: f.keysRatio,
  goldBase: f.goldBase,
  usdBase: f.usdBase,
  growth: f.growth,
  chanceBps: f.chanceBps,
  transformChanceBps: f.transformChanceBps,
}

describe('forge ladder', () => {
  it('has 2,496 steps: 10 Standard levels and 2,486 KEYS steps', () => {
    expect(TOTAL_STEPS).toBe(2_496)
    expect(TOTAL_STEPS - STANDARD_STEPS).toBe(2_486)
  })

  it('levels up inside a band and transforms at its end', () => {
    expect(nextStep({ tier: 'standard', plus: 0 })).toMatchObject({ type: 'level', to: { tier: 'standard', plus: 1 }, index: 0 })
    expect(nextStep({ tier: 'standard', plus: 10 })).toMatchObject({ type: 'transform', to: { tier: 'paragon', plus: 0 }, index: 10 })
    expect(nextStep({ tier: 'paragon', plus: 0 })).toMatchObject({ type: 'level', index: 11 })
    expect(nextStep({ tier: 'primal', plus: 1_250 })).toMatchObject({ type: 'transform', to: { tier: 'pal' }, index: 2_495 })
    expect(nextStep({ tier: 'pal', plus: 0 })).toEqual({ type: 'max' })
    expect(globalLevel({ tier: 'paragon', plus: 0 })).toBe(10)
  })

  it('charges KEYS from the Paragon transformation on, rising every step', () => {
    expect(stepCost(nextStep({ tier: 'standard', plus: 9 }), params).key).toBe(0)
    const first = stepCost(nextStep({ tier: 'standard', plus: 10 }), params).key
    const second = stepCost(nextStep({ tier: 'paragon', plus: 0 }), params).key
    expect(first).toBeGreaterThan(0)
    expect(second).toBeGreaterThan(first)
  })

  it('reaches Primal Ancient Legendary in about 317 days for a player always in the top two', () => {
    const keyboardAndMaster = 2 * keysForFullCurve(params)
    expect(keyboardAndMaster / f.topTwoDailyKeys).toBeCloseTo(317, 5)
    expect(params.keysFirst * KEY_PER_KEYS).toBeGreaterThan(0)
  })

  it('makes a Boost Scroll certain and keeps the odds otherwise', () => {
    const step = nextStep({ tier: 'paragon', plus: 4 })
    expect(chanceBps(step, params, true)).toBe(10_000)
    expect(chanceBps(step, params, false)).toBe(7_500)
  })

  it('caps items by the Master: one to that, one to this', () => {
    const lvl = nextStep({ tier: 'standard', plus: 0 })
    expect(capProblem('keyboard', lvl, { tier: 'standard', plus: 0 })).toContain('Reforge the Master first')
    expect(capProblem('keyboard', lvl, { tier: 'standard', plus: 1 })).toBeNull()
    const transform = nextStep({ tier: 'standard', plus: 10 })
    expect(capProblem('keyboard', transform, { tier: 'standard', plus: 10 })).toContain('Paragon Master first')
    expect(capProblem('keyboard', transform, { tier: 'paragon', plus: 0 })).toBeNull()
    expect(capProblem('master', lvl, null)).toBeNull()
  })

  it('names the Master rule Quantum Reforge: codes agree with capProblem, EN is capProblem, TR exists', () => {
    expect(capProblem('keyboard', nextStep({ tier: 'standard', plus: 0 }), null)).toBe('You need a Quantum Reforge Master to reforge.')
    // Her bant sınırı × her Master: kod ⇔ cümle, EN metin = capProblem birebir.
    const orneklar = TIERS.flatMap((t) => [0, 1, t.levels].map((plus) => ({ tier: t.id as Tier, plus })))
    const masterlar = [null, ...orneklar]
    let karsilastirilan = 0
    for (const item of orneklar) {
      const step = nextStep(item)
      for (const kind of ['keyboard', 'master'] as const) {
        for (const m of masterlar) {
          const cumle = capProblem(kind, step, m)
          const kod = masterEngeli(kind, step, m)
          expect(kod === null).toBe(cumle === null)
          if (kod) expect(engelMetni(kod).en).toBe(cumle)
          karsilastirilan++
        }
      }
    }
    expect(karsilastirilan).toBeGreaterThan(500)
    // T18: oyuncuya giden hiçbir engel satırı mekaniğe "Forge" demez (Reforge serbest).
    // S2-k: KEYS_REQUIRED ("KEYS aren't in the game yet") düştü → NO_KEYS; aynı-eşya iki kodu doğdu.
    const kodlar: EngelKodu[] = ['LEGEND_LOST', 'TRIAL', 'MAX', 'MASTER_MISSING', 'MASTER_LEVEL', 'MASTER_TIER', 'MATERIAL_REQUIRED', 'MATERIAL_NOT_IDENTICAL', 'MATERIAL_IN_USE', 'NO_COPY_SCROLL', 'NO_BOOST_SCROLL', 'NO_GOLD', 'NO_FUNDS', 'NO_KEYS']
    for (const kod of kodlar) {
      const m = engelMetni({ kod, seviye: 3, kademe: 'paragon', gold: 10, usd: 100, keys: 67_000_000, haveKeys: 0 })
      for (const s of [m.en, m.tr]) {
        expect(s.length).toBeGreaterThan(0)
        expect(s).not.toMatch(/\bforge\b/i)
      }
      expect(m.tr).not.toBe(m.en)
    }
  })

  it('says a lost Satoshi\'s Keyboard in its own words, never as a trial (KARAR 28 b)', () => {
    const kayip = engelMetni({ kod: 'LEGEND_LOST' })
    const deneme = engelMetni({ kod: 'TRIAL' })
    expect(kayip.en).not.toBe(deneme.en)
    expect(kayip.tr).not.toBe(deneme.tr)
    for (const s of [kayip.en, kayip.tr]) {
      expect(s).toContain("Satoshi's Keyboard")
      expect(s).not.toMatch(/trial|deneme|Primal Ancient Legendary/i)
    }
    expect(kayip.en).toMatch(/\blost\b/)
    expect(kayip.tr).toMatch(/kaybedil/)
  })

  it('sums the KEYS curve in closed form: keysForFullCurve equals the step-by-step sum', () => {
    let toplam = 0
    let item = { tier: 'standard' as Tier, plus: STANDARD_STEPS }
    for (let i = STANDARD_STEPS; i < TOTAL_STEPS; i++) {
      const step = nextStep(item)
      if (step.type === 'max') break
      toplam += params.keysFirst * Math.pow(params.keysRatio, step.index - STANDARD_STEPS)
      item = step.to
    }
    expect(nextStep(item)).toEqual({ type: 'max' })
    expect(keysForFullCurve(params) / toplam).toBeCloseTo(1, 9)
    expect(FORGE_PARAMS).toEqual(params)
  })
})

describe('Quantum Reforge preview (server, sk-forge/engel.rules)', () => {
  const temel: OnizlemeGirdisi = {
    kind: 'keyboard',
    item: { tier: 'standard', plus: 0 },
    lost: false,
    trial: false,
    master: { tier: 'standard', plus: 1 },
    scrolls: { copy: 3, boost: 1 },
    balances: { gold: 300, usdCents: 1_000_000, keyUnits: 0n },
    keysEarnable: false,
    boost: false,
    copy: true,
    malzeme: null,
  }

  it('prices the first step at 10 gold and $100 (10,000 cents) with 90% odds; Boost makes it 100%', () => {
    const o = onizle(temel)
    expect(o.cost).toEqual({ gold: 10, usd: 10_000, keys: 0 })
    expect(o.chanceBps).toBe(9_000)
    expect(o.engel).toBeNull()
    expect(o.masterOk).toBe(true)
    expect(onizle({ ...temel, boost: true }).chanceBps).toBe(10_000)
  })

  it('reports the first blocker in order: LEGEND_LOST › TRIAL › MAX › Master › material › scrolls › gold › $ › KEYS', () => {
    const kod = (g: Partial<OnizlemeGirdisi>) => onizle({ ...temel, ...g }).engel?.kod ?? null
    // KARAR 28 (b): kaybedilmiş Satoshi's Keyboard deneme DEĞİL — kendi kodu, her engelden önce.
    expect(kod({ lost: true, item: { tier: 'pal', plus: 0 } })).toBe('LEGEND_LOST')
    expect(kod({ lost: true, trial: true, master: null })).toBe('LEGEND_LOST')
    expect(kod({ lost: false, trial: true, item: { tier: 'pal', plus: 0 } })).toBe('TRIAL')
    expect(kod({ trial: true, master: null })).toBe('TRIAL')
    expect(kod({ item: { tier: 'pal', plus: 0 } })).toBe('MAX')
    // S2-k: KEYS gerçek bakiye → prototip sırası: önce Master, KEYS en sonda (gold ve $'dan sonra).
    expect(kod({ item: { tier: 'standard', plus: 10 }, master: null })).toBe('MASTER_MISSING')
    expect(kod({ item: { tier: 'standard', plus: 10 }, master: { tier: 'standard', plus: 10 } })).toBe('MASTER_TIER')
    expect(kod({ item: { tier: 'standard', plus: 10 }, master: { tier: 'paragon', plus: 0 } })).toBe('NO_KEYS')
    expect(kod({ master: null })).toBe('MASTER_MISSING')
    expect(kod({ master: { tier: 'standard', plus: 0 } })).toBe('MASTER_LEVEL')
    expect(kod({ master: { tier: 'standard', plus: 0 }, kind: 'master' })).toBeNull()
    expect(kod({ copy: false })).toBe('MATERIAL_REQUIRED')
    expect(kod({ scrolls: { copy: 0, boost: 1 } })).toBe('NO_COPY_SCROLL')
    expect(kod({ boost: true, scrolls: { copy: 1, boost: 0 } })).toBe('NO_BOOST_SCROLL')
    expect(kod({ balances: { gold: 9, usdCents: 1_000_000, keyUnits: 0n } })).toBe('NO_GOLD')
    expect(kod({ balances: { gold: 10, usdCents: 9_999, keyUnits: 0n } })).toBe('NO_FUNDS')
    expect(kod({ balances: { gold: 10, usdCents: 10_000, keyUnits: 0n } })).toBeNull()
  })

  it('NO_KEYS source line has two states, read from keysEarnable (KARAR 55 f); cost is shown in both', () => {
    const adim = { item: { tier: 'standard', plus: 10 } as const, master: { tier: 'paragon', plus: 0 } as const }
    const kapali = onizle({ ...temel, ...adim, keysEarnable: false }).engel!
    const acik = onizle({ ...temel, ...adim, keysEarnable: true }).engel!
    expect([kapali.kod, acik.kod]).toEqual(['NO_KEYS', 'NO_KEYS'])
    expect(kapali.keys).toBeGreaterThan(0)
    expect(acik.keys).toBe(kapali.keys)
    // Onay 290 (3b): mod adı Craft → Ranked (plan § 0.3 «Canlı dil»); cümlenin geri kalanı aynı.
    expect(engelMetni(kapali).en).toMatch(/^This step needs \d+\.\d{4} KEYS\. You have 0\.0000 KEYS\. Ranked ranking doesn't pay KEYS yet; KEYS can't be bought\.$/)
    expect(engelMetni(kapali).tr).toMatch(/ Ranked sıralaması henüz KEYS ödemiyor; KEYS satın alınamaz\.$/)
    expect(engelMetni(acik).en).toMatch(/ KEYS are earned only from Ranked ranking at the daily cutoff; they can't be bought\.$/)
    expect(engelMetni(acik).tr).toMatch(/ KEYS yalnız Ranked sıralamasından, günlük kesimde kazanılır; satın alınamaz\.$/)
    expect(keysKaynakSatiri(false)).not.toEqual(keysKaynakSatiri(true))
  })
})

describe('NFT conversion', () => {
})

describe('packs', () => {
  it('publishes odds that add up to 100%', () => {
    for (const pack of PACKS) expect(pack.odds.reduce((n, r) => n + r.weightBps, 0)).toBe(10_000)
  })

  it('maps rolls onto the odds table', () => {
    const pack = PACKS[1]
    expect(pickOdds(pack, 0).id).toBe('common')
    expect(pickOdds(pack, 9_999).id).toBe('relic')
    expect(pickCosmetic('relic', 9_999).rarity).toBe('relic')
  })

  it('buys items back at 85% of the pack price', () => {
    expect(BUYBACK_RATE).toBe(0.85)
    expect(buybackAmount(PACKS[0], 'gold')).toBe(102)
  })
})

describe('ⓘ forge.trial (2.0 ek sayfası, tools/sk-icerik/ek)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const en = require('../../src/content/sk/info/forge.icerik.json').sayfalar['forge.trial']
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const tr = require('../../src/content/sk/info-tr/forge.icerik.tr.json').sayfalar['forge.trial']

  it('quotes the server’s own TRIAL line in EN and TR and never calls the mechanic “Forge”', () => {
    const satir = engelMetni({ kod: 'TRIAL' })
    expect(en.prototip).toContain(`“${satir.en}”`)
    expect(tr.prototip).toContain(`“${satir.tr}”`)
    for (const s of [en.baslik, en.nedir, ...en.nasil, en.prototip, en.urun, tr.baslik, tr.nedir, ...tr.nasil, tr.prototip]) {
      expect(s).not.toMatch(/\bforge\b/i)
    }
    expect(tr.nasil).toHaveLength(en.nasil.length)
  })
})
