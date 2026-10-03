/**
 * SK paketleri — saf vektörler (M2 · S2-c, `M2-MIMARI-NOTU.md` §7 madde 1)
 *
 *  P1 — Oran tablosu: her paket 10 000 bps; `pickOdds` her sınırda doğru
 *       satıra düşer (acc-1 → satır, acc → sonraki), 9 999 son satır.
 *  P2 — %85 geri alım sunucu biriminde: gold tam, H2O centi, KEYS keyUnits
 *       (S2-k: prototipin üçüncü sütunu döndü); zincir ücreti iade edilmez.
 *  P3 — Kozmetik seçimi: ikinci zar seçilen nadirliğin DIŞINA çıkmaz ve
 *       bps aralığı havuzun her kozmetiğine ulaşır.
 *  P4 — Katalog + pencere: `GET /sk/packs` gövdesi prototip tablosunun
 *       aynası (oran yalnız sunucudan); geri alım son açılışta 60 sn, daha
 *       yeni açılış gelince onun anında kapanır.
 *  P5 — Ad kuralı (T18 · M2 §9 D1): paket ve kozmetik OYUNCU METNİ
 *       (`name` · `blurb` · `label`) "Forge" kelimesini taşımaz; mekaniğin
 *       adı Quantum Reforge. Kimlikler (`frame-forge-iron`) iç anahtar, serbest.
 */
import { COSMETICS, STREAK_COSMETICS, type Rarity } from '../../src/features/sk-klavye/cosmetics.rules'
import { BUYBACK_RATE, PACKS, PACK_BY_ID, pickCosmetic, pickOdds } from '../../src/features/sk-klavye/packs.rules'
import {
  GERI_ALIM_PENCERESI_MS,
  ORAN_TOPLAMI_BPS,
  geriAlimAcik,
  geriAlimSonu,
  paketBedeli,
  paketKatalogu,
} from '../../src/features/sk-paket/paket.rules'

describe('SK paketleri (saf)', () => {
  it('P1 · oranlar 10 000 bps, pickOdds sınırları', () => {
    for (const pack of PACKS) {
      expect(pack.odds.reduce((n, r) => n + r.weightBps, 0)).toBe(ORAN_TOPLAMI_BPS)
      let acc = 0
      pack.odds.forEach((row, i) => {
        expect(pickOdds(pack, acc).id).toBe(row.id)
        acc += row.weightBps
        expect(pickOdds(pack, acc - 1).id).toBe(row.id)
        if (i < pack.odds.length - 1) expect(pickOdds(pack, acc).id).toBe(pack.odds[i + 1].id)
      })
      expect(pickOdds(pack, 9_999).id).toBe(pack.odds[pack.odds.length - 1].id)
    }
    expect(pickOdds(PACK_BY_ID.scroll, 5_499).id).toBe('copy-1')
    expect(pickOdds(PACK_BY_ID.scroll, 5_500).id).toBe('copy-3')
    expect(pickOdds(PACK_BY_ID.scroll, 9_950).id).toBe('boost-5')
  })

  it('P2 · %85 geri alım: gold tam, H2O centi, ücret iade edilmez', () => {
    expect(BUYBACK_RATE).toBe(0.85)
    expect(paketBedeli(PACK_BY_ID.scroll, 'gold')).toEqual({ price: 120, chainFee: 1, buyback: 102 })
    expect(paketBedeli(PACK_BY_ID.cosmetic, 'gold')).toEqual({ price: 200, chainFee: 1, buyback: 170 })
    expect(paketBedeli(PACK_BY_ID.scroll, 'h2o')).toEqual({ price: 3_000, chainFee: 20, buyback: 2_550 })
    expect(paketBedeli(PACK_BY_ID.cosmetic, 'h2o')).toEqual({ price: 4_500, chainFee: 20, buyback: 3_825 })
    // S2-k: KEYS (keyUnits, 1 KEYS = 1e8) — prototipin `buybackAmount`ı iki haneye yuvarlar (1,275 → 1,27; 2,125 → 2,13).
    expect(paketBedeli(PACK_BY_ID.scroll, 'keys')).toEqual({ price: 150_000_000, chainFee: 1_000_000, buyback: 127_000_000 })
    expect(paketBedeli(PACK_BY_ID.cosmetic, 'keys')).toEqual({ price: 250_000_000, chainFee: 1_000_000, buyback: 213_000_000 })
    for (const pack of PACKS) {
      for (const p of ['gold', 'h2o'] as const) {
        const b = paketBedeli(pack, p)
        expect(Number.isInteger(b.price) && Number.isInteger(b.chainFee) && Number.isInteger(b.buyback)).toBe(true)
        // kötü şans en çok %15 + zincir ücreti
        expect(b.price + b.chainFee - b.buyback).toBe(Math.round(b.price * 0.15) + b.chainFee)
      }
    }
  })

  it('P3 · kozmetik seçimi nadirlik içinde ve havuzun tamamına ulaşır', () => {
    for (const rarity of ['common', 'rare', 'epic', 'relic'] as Rarity[]) {
      const havuz = COSMETICS.filter((c) => c.rarity === rarity).map((c) => c.id)
      const gorulen = new Set<string>()
      for (let bps = 0; bps < 10_000; bps += 7) {
        const c = pickCosmetic(rarity, bps)
        expect(c.rarity).toBe(rarity)
        gorulen.add(c.id)
      }
      gorulen.add(pickCosmetic(rarity, 9_999).id)
      expect([...gorulen].sort()).toEqual([...havuz].sort())
    }
  })

  it('P4 · katalog aynası + geri alım penceresi; KEYS sütunu yalnız keysAcik (KARAR 55)', () => {
    const k = paketKatalogu(false, true)
    expect(k.map((p) => p.id)).toEqual(['scroll', 'cosmetic'])
    for (const p of k) {
      const kaynak = PACK_BY_ID[p.id]
      expect(Object.keys(p.price).sort()).toEqual(['gold', 'h2o', 'keys']) // S2-k: KEYS döndü (M3 defteri)
      expect(p.odds).toEqual(kaynak.odds.map(({ id, label, weightBps, rarity }) => ({ id, label, weightBps, rarity })))
      expect(p.buyback).toEqual({
        gold: paketBedeli(kaynak, 'gold').buyback,
        h2o: paketBedeli(kaynak, 'h2o').buyback,
        keys: paketBedeli(kaynak, 'keys').buyback,
      })
    }
    // KARAR 55 (b–c): varsayılan ve keysAcik=false → `keys` anahtarı HİÇ yok (üç kayıtta da).
    for (const kapali of [paketKatalogu(), paketKatalogu(true, false)]) {
      for (const p of kapali) {
        for (const kayit of [p.price, p.chainFee, p.buyback]) expect(Object.keys(kayit).sort()).toEqual(['gold', 'h2o'])
      }
    }
    expect(GERI_ALIM_PENCERESI_MS).toBe(60_000)
    const t = 1_000_000
    expect(geriAlimSonu(t, null)).toBe(t + 60_000)
    expect(geriAlimSonu(t, t + 5_000)).toBe(t + 5_000)
    expect(geriAlimSonu(t, t + 90_000)).toBe(t + 60_000)
    expect(geriAlimAcik(t + 59_999, t + 60_000)).toBe(true)
    expect(geriAlimAcik(t + 60_000, t + 60_000)).toBe(false)
  })

  it('P5 · oyuncu metninde "Forge" yok (Quantum Reforge tek ad)', () => {
    const metinler = [
      ...paketKatalogu().flatMap((p) => [p.name, p.blurb, ...p.odds.map((o) => o.label)]),
      ...[...COSMETICS, ...STREAK_COSMETICS].flatMap((c) => [c.name, c.blurb]),
    ]
    expect(metinler.length).toBeGreaterThan(50) // vakum: katalog boşalırsa yeşil sayılmaz
    expect(metinler.filter((m) => /\bforge\b/i.test(m))).toEqual([])
    expect(PACK_BY_ID.scroll.blurb).toContain('Quantum Reforge')
  })
})
