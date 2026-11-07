/**
 * S-P14-2a — P14 kipi (zamana-yayma-p14.ts) = pilot P14 fonksiyonları.
 *
 * E · Eşdeğerlik: `tools/sk-icerik/p14-kural-uret.cjs` pilotun KENDİ riskOf/curveRate/dolum/voidAdim/isaretle/ozetle'sini
 *     Node vm'de koşturup `train/p14-kural.json` yazar (pilot sha256 kayıtlı). Server aynı girdiyle `ac` → `ilerlet` (günün
 *     son 1m mumu + adım örneği) → `kismiVoid` (adım VOID) → bitiş; her adım ve iki planın özeti birebir.
 * K · Kurallar: puan (geleceğe bakış 0, pencere, σ = 0), pay eğrisi, bölge, karar şeması, uç bağı (istemci gün listesi
 *     gönderemez, gösterge yoksa 409), adım/yol/bitiş VOID ayrımı (KARAR 140 · E2 · KARAR A), BIRAK, kip dağıtımı.
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { TrainHatasi, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { kartAdimi, p14GorunurDurum, p14Karnesi, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { zamanaYaymaKalibi } from '../../src/features/sk-train/kalip/zamana-yayma'
import { p14KipiMi, zamanaYaymaKipi } from '../../src/features/sk-train/kalip/zamana-yayma-kip'
import {
  degerlemePuani,
  gostergeBolgesi,
  hizPayi,
  normCdf,
  P14_ARALIK_MS,
  p14IstemciTurAc,
  p14Kalibi,
  p14Gostergesi,
  p14KayittanMi,
  p14Onizlemesi,
  p14Sabitleri,
  type GunKapanisi,
  type P14Durumu,
  type P14IcKarari,
  type P14Sonucu,
} from '../../src/features/sk-train/kalip/zamana-yayma-p14'
import { ADIM_ARALIKLARI, P14GorunurDurumSemasi, P14OnizlemeDtoSemasi } from '../../src/features/sk-train/train.schema'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any

const s = (deger: string | number) => ({ deger, kaynakIzi: 'UCT88WB1' })
/** P14-PLAN §3 Sözleşme + §6 E3 (`ARALIKLAR 1m,1h,1d`, varsayılan 1d). C-P14 (538) ders JSON'unu getirince içerik testi aynı değerleri sabitler. */
const S: DersSabitleri = {
  FEE: s(0.001), SEMBOLLER: s('BTCUSDT,ETHUSDT,SOLUSDT'), TUTARLAR: s('1000,5000,10000'), ADIMLAR: s('7,14,30,60'), ARALIKLAR: s('1m,1h,1d'),
  CFG_SYM: s('BTCUSDT'), CFG_AMOUNT: s(5000), CFG_N: s(30), CFG_IV: s('1d'), BERABERE: s(0.001),
  GOSTERGE_PENCERE: s('60,1000'), ALIM_BOLGESI: s(25), HIZ_EGRISI: s('0:10,10:5,25:1'), YETIS_KAT: s(2), MIN_DOLUM: s(1), BASLANGICLAR: s('gentle,catch'),
}
const GUN = 864e5
const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/p14-kural.json'), 'utf8')) as Herhangi
const yakin = (a: number | null, b: number | null, k = 9) => {
  if (a === null || b === null) return expect(a).toBe(b)
  return expect(a).toBeCloseTo(b, k)
}
const ornek = (t: number, p: number, kaynak = 'aggTrade:1'): Mum => ({ openTime: t, closeTime: t, open: p, high: p, low: p, close: p, volume: 0, kaynak } as Mum)
const gunSonuMumu = (T: number, c: number): Mum => ({ openTime: T - 59_999, closeTime: T, open: c, high: c, low: c, close: c, volume: 0 })
const turu = (karar: P14IcKarari, dv: P14Durumu, imlec: number | null) =>
  ({ kalip: 'zamana-yayma', durum: 'ACIK', sembol: 'BTCUSDT', aralik: '1m', karar, durumVerisi: dv, acilisMumMs: null, sonIslenenMumMs: imlec, dolumlar: [], oyuncuKarari: true }) as Herhangi

/** Fikstür vakasını Server'da koşturur: açılış → her adım (önce arada kapanan günlerin son 1m mumu) → bitiş. */
function kos(v: Herhangi): { dv: P14Durumu; sonuc: P14Sonucu } {
  const g = v.girdi
  const karar = p14Kalibi.dogrula(S, { sembol: 'BTCUSDT', tutar: g.amount, adim: g.n, aralik: '1d', baslangic: g.start, secim: g.pick, gunler: g.seed })
  let dv = p14Kalibi.ac(S, karar, { sembol: 'BTCUSDT', fiyat: g.fiyatlar[0], zamanMs: g.t0 }).durumVerisi
  let imlec: number | null = null
  for (let k = 1; k <= g.n; k++) {
    const t = g.t0 + k * GUN
    const mumlar = g.gunSonlari.filter((x: Herhangi) => x.k === k).map((x: Herhangi) => gunSonuMumu(x.T, x.c))
    if (k === g.n) {
      const a = p14Kalibi.ilerlet(S, turu(karar, dv, imlec), [...mumlar, ornek(g.endT, g.endP, g.kaynaklar?.[g.n] ?? undefined)])
      expect(a.durum).toBe('KAPANDI')
      return { dv: a.durumVerisi, sonuc: a.sonuc as unknown as P14Sonucu }
    }
    if (mumlar.length) {
      dv = p14Kalibi.ilerlet(S, turu(karar, dv, imlec), mumlar).durumVerisi
      imlec = mumlar[mumlar.length - 1]!.openTime
    }
    if (g.voidAdimlar.includes(k)) {
      const kv = p14Kalibi.kismiVoid(S, turu(karar, dv, imlec), 'market-data-unavailable', { eksikMumMs: t, kaynak: 'aggTrades' })!
      expect([kv.adim.durum, kv.sonIslenenMumMs]).toEqual(['ACIK', imlec])
      dv = kv.adim.durumVerisi
    } else {
      // X44: `girdi.kaynaklar` (yalnız `uretim-kayittan`) adımın kaynağını üretim biçimiyle verir; yoksa P06 biçimi `aggTrade:1`.
      const a = p14Kalibi.ilerlet(S, turu(karar, dv, imlec), [ornek(t + 500, g.fiyatlar[k], g.kaynaklar?.[k] ?? undefined)])
      expect(a.durum).toBe('ACIK')
      dv = a.durumVerisi
    }
  }
  throw new Error('ulaşılmaz')
}

describe('E · Server P14 = pilot fonksiyonları (kural fikstürü)', () => {
  it('fikstür pilotun kendi kodundan; geçmiş gerçek BTC 1d (P10 vektörü); pilot sabitleri = ders sabitleri', () => {
    expect(F.pilot.dosya).toBe('icerik/pilotlar/P14-Y032-degerleme-hizi.html')
    expect(F.pilot.sha256).toMatch(/^[0-9a-f]{64}$/)
    const k = p14Sabitleri(S)
    expect([F.GAUGE.minDays, F.GAUGE.maxDays, F.GAUGE.buyZone, F.GAUGE.curve, F.GAUGE.catchUp, F.GAUGE.minFill, F.FEE])
      .toEqual([k.pencere.min, k.pencere.max, k.alimBolgesi, k.egri, k.yetisKat, k.minDolum, k.fee])
    expect(F.vakalar.map((v: Herhangi) => v.ad)).toEqual(['gercek-yumusak-duz', 'gercek-yetis-hizli', 'gercek-void-adim', 'gercek-dusuk-yuzdelik', 'ucuz-kuru', 'uretim-kayittan'])
  })

  for (const v of F.vakalar) {
    it(`${v.ad}: her adım (puan · pay · düz/hızlı tutar · not) ve iki planın özeti birebir`, () => {
      const { dv, sonuc } = kos(v)
      const ps = v.pilot.steps
      expect(dv.adimlar.length).toBe(ps.length)
      dv.adimlar.forEach((a, i) => {
        const p = ps[i]
        expect([a.k, a.not, a.p]).toEqual([p.k, p.note, p.p])
        yakin(a.puan, p.risk)
        yakin(a.pay, p.rate)
        yakin(a.aUsd, p.a)
        yakin(a.bUsd, p.b)
      })
      for (const [ad, pl] of [['flat', v.pilot.A], ['paced', v.pilot.B]] as const) {
        const o = sonuc.planlar[ad]
        yakin(o.ort, pl.avg)
        for (const [a, b] of [[o.adet, pl.qty], [o.kalanNakit, pl.cash], [o.sonDeger, pl.final], [o.ucret, pl.fee], [o.brut, pl.gross], [o.net, pl.pl], [o.enKotu, pl.worst], [o.enIyi, pl.best]] as const) yakin(a, b, 6)
        expect(o.dolumSayisi).toBe(pl.fills)
      }
      expect([sonuc.nakitTukendiAdim, sonuc.voidAdim, sonuc.ucuzAdim, sonuc.dip, sonuc.tepe]).toEqual([v.pilot.B.dry, v.pilot.voids, v.pilot.cheap, v.pilot.low, v.pilot.high])
    })
  }

  // X44: üretim biçimli adım (`gecmis-aggTrades:<a>`, `tp-sl-tur.ts › kaynakAdi`) kayıt sayılır — P06 biçimi `aggTrade:` değil,
  // üretimin kendi biçimiyle. Görünür durumun `kayit` bayrağı ve karnenin `kayittanAdim`ı aynı kuraldan (`p14KayittanMi`).
  it('uretim-kayittan: kayıttan adımların kaynağı üretim biçimi; görünür `kayit` true, karne `kayittanAdim` = kayıttan adım sayısı', () => {
    const v = F.vakalar.find((x: Herhangi) => x.ad === 'uretim-kayittan')
    const kaynaklar: (string | null)[] = v.girdi.kaynaklar
    expect(kaynaklar).toHaveLength(v.girdi.n + 1)
    expect(kaynaklar[0]).toBeNull()
    for (const k of kaynaklar.slice(1)) expect(k).toMatch(/^gecmis-aggTrades:\d+$/)
    const { dv, sonuc } = kos(v)
    const kayittan = dv.adimlar.filter((a) => a.k > 0)
    expect(kayittan.length).toBeGreaterThan(0)
    for (const a of kayittan) {
      expect(a.kaynak).toBe(kaynaklar[a.k])
      expect(p14KayittanMi(a.kaynak)).toBe(true)
    }
    expect(dv.adimlar.find((a) => a.k === 0)!.kaynak).not.toMatch(/^gecmis-aggTrades:/)
    const g = p14GorunurDurum(S, dv, null, false, null)
    expect(g.adimlar.filter((a) => a.k > 0).every((a) => a.kayit && a.kaynak.startsWith('gecmis-aggTrades:'))).toBe(true)
    expect(g.adimlar.find((a) => a.k === 0)!.kayit).toBe(false)
    expect(sonuc.kayittanAdim).toBe(kayittan.length)
    expect(p14Karnesi(sonuc as unknown as Record<string, unknown>).plan.kayittanAdim).toBe(kayittan.length)
  })

  it('vakalar kuralları gezer: nobuy · void · dry · eğri ara değeri · YETİŞ; düz plan VOID adımın payını son adımda alır', () => {
    const notlar = new Set(F.vakalar.flatMap((v: Herhangi) => v.pilot.steps.map((x: Herhangi) => x.note)))
    expect([...notlar].sort()).toEqual(['dry', 'nobuy', 'void', null].sort())
    const ara = F.vakalar.find((v: Herhangi) => v.ad === 'gercek-dusuk-yuzdelik').pilot.steps.filter((x: Herhangi) => x.risk > 10 && x.risk < 25)
    expect(ara.length).toBeGreaterThan(5)
    const vd = kos(F.vakalar.find((v: Herhangi) => v.ad === 'gercek-void-adim')).sonuc
    expect(vd.planlar.flat.kalanNakit).toBeCloseTo(0, 6) // VOID adımın payı son adımda (pilot :408)
    expect(vd.planlar.flat.dolumSayisi).toBe(6)
  })
})

describe('K · kurallar', () => {
  const pen = { min: 60, max: 1000 }
  const seri = (n: number, f: (i: number) => number, son = 1_000 * GUN): GunKapanisi[] => Array.from({ length: n }, (_, i) => [son - (n - i) * GUN - 1, f(i)] as GunKapanisi)

  it('puan: yalnız t anından ÖNCE kapanan günler (T < t) — geleceğe bakış 0', () => {
    const g = seri(80, (i) => 100 + i)
    const sonT = g[g.length - 1]![0]
    const once = degerlemePuani(g, 150, sonT, pen)! // son gün T = t → dışarıda
    const sonra = degerlemePuani(g, 150, sonT + 1, pen)!
    expect([once.gun, sonra.gun]).toEqual([79, 80])
    expect(degerlemePuani(g, 150, sonT + 1, pen)).toEqual(degerlemePuani([...g, [sonT + GUN, 1e9]], 150, sonT + 1, pen))
  })
  it('puan: < min gün → null · σ = 0 → null · p ≤ 0 → null · pencere son max gün', () => {
    expect(degerlemePuani(seri(59, (i) => 100 + i), 120, Infinity, pen)).toBeNull()
    expect(degerlemePuani(seri(90, () => 1), 2, Infinity, pen)).toBeNull() // ln 1 = 0 → σ tam 0 (pilot `!(sd>0)`; sabit 100 serisi kayan noktada σ ≈ 5e-15 verir, pilotta da)
    expect(degerlemePuani(seri(90, (i) => 100 + i), 0, Infinity, pen)).toBeNull()
    const uzun = seri(1100, (i) => 100 + (i % 37))
    expect(degerlemePuani(uzun, 120, Infinity, pen)!.gun).toBe(1000)
    expect(degerlemePuani(uzun, 120, Infinity, pen)).toEqual(degerlemePuani(uzun.slice(-1000), 120, Infinity, pen))
  })
  it('Φ: pilot katsayıları (0 → 0,5; simetrik)', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6)
    expect(normCdf(1)).toBeCloseTo(0.8413, 4)
    expect(normCdf(-1.3) + normCdf(1.3)).toBeCloseTo(1, 6)
  })
  it('pay eğrisi: [0,10] [10,5] [25,1] doğrusal; > 25 → 0; null → 0; YETİŞ × 2, tavan 100', () => {
    const k = p14Sabitleri(S)
    expect([0, 5, 10, 17.5, 25, 25.0001, 60].map((x) => hizPayi(x, false, k))).toEqual([10, 7.5, 5, 3, 1, 0, 0])
    expect([hizPayi(5, true, k), hizPayi(null, true, k), hizPayi(0, true, { ...k, yetisKat: 20 })]).toEqual([15, 0, 100])
  })
  it('bölge: ≤ 25 cheap · ≥ 75 exp · arası mid', () => {
    expect([0, 25, 25.01, 74.99, 75, 100].map((x) => gostergeBolgesi(x, 25))).toEqual(['cheap', 'cheap', 'mid', 'mid', 'exp', 'exp'])
  })
  it('karar: SEÇİM zorunlu, liste dışı 400 (alan adlarıyla), P06 gövdesi (`parca`/`now`) 400', () => {
    const iyi = { sembol: 'BTCUSDT', tutar: 5000, adim: 30, aralik: '1d', baslangic: 'gentle', secim: 'paced', gunler: [] }
    expect(p14Kalibi.dogrula(S, iyi).secim).toBe('paced')
    const { secim: _s, ...secimsiz } = iyi
    for (const b of [secimsiz, { ...iyi, secim: 'now' }, { ...iyi, parca: 7 }, { ...iyi, baslangic: 'soft' }]) {
      const h = (() => { try { p14Kalibi.dogrula(S, b) } catch (e) { return e as TrainHatasi } })()!
      expect([h.kod, h.http]).toEqual(['INVALID_DECISION', 400])
    }
    const h = (() => { try { p14Kalibi.dogrula(S, { ...iyi, adim: 9, aralik: '4h' }) } catch (e) { return e as TrainHatasi } })()!
    expect(h.ayrinti).toEqual({ hatalar: ['adim', 'aralik'] })
  })
  it('uç bağı: istemci gün listesi gönderemez (400); sunucu kapanmış 1d okur; okunamaz ya da az gün → 409 GOSTERGE_YOK', async () => {
    const simdi = 2_000 * GUN + 5_000
    const mumlar = Array.from({ length: 100 }, (_, i): Mum => ({ openTime: (1_901 + i) * GUN, closeTime: (1_902 + i) * GUN - 1, open: 1, high: 1, low: 1, close: 100 + i, volume: 0 }))
    const govde = { sembol: 'BTCUSDT', tutar: 5000, adim: 30, aralik: '1d', baslangic: 'catch', secim: 'flat' }
    const istenen: unknown[] = []
    const b = (m: Mum[] | null) => ({ sabitler: S, karar: govde as Record<string, unknown>, simdiMs: simdi, kapanmisMumlar: async (...a: unknown[]) => (istenen.push(a), m) })
    const e = await p14IstemciTurAc(b(mumlar))
    expect(istenen[0]).toEqual(['BTCUSDT', '1d', 1000, true]) // X22 N3 · X49: kısa geçmişli sembol kabul (gün eşiği P14'te)
    expect(e.karar.gunler.length).toBe(99) // son mumun kapanışı simdi'den sonra → kapanmamış, dışarıda
    expect(e.karar.gunler.every(([T]) => T < simdi)).toBe(true)
    const h400 = await p14IstemciTurAc({ ...b(mumlar), karar: { ...govde, gunler: [] } }).catch((x) => x)
    expect([h400.kod, h400.http]).toEqual(['INVALID_DECISION', 400])
    for (const m of [null, mumlar.slice(0, 50)]) {
      const h = await p14IstemciTurAc(b(m)).catch((x) => x)
      expect([h.kod, h.http, h.ayrinti.neden]).toEqual(['MARKET_OFFLINE', 409, 'GOSTERGE_YOK'])
    }
  })
  it('açılış: canlı yok → 409; gösterge yok (σ = 0) → 409 GOSTERGE_YOK, tur açılmaz', () => {
    const k = p14Kalibi.dogrula(S, { sembol: 'BTCUSDT', tutar: 5000, adim: 7, aralik: '1d', baslangic: 'gentle', secim: 'flat', gunler: seri(90, () => 1) })
    expect(() => p14Kalibi.ac(S, k, null)).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(() => p14Kalibi.ac(S, k, { sembol: 'BTCUSDT', fiyat: 1, zamanMs: 1_000 * GUN })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE', ayrinti: { neden: 'GOSTERGE_YOK', gun: 90 } }))
  })

  describe('KARAR 140 / E2 / KARAR A — veri boşluğu', () => {
    const t0 = 1_000 * GUN + 36e5
    const k = p14Kalibi.dogrula(S, { sembol: 'BTCUSDT', tutar: 1000, adim: 7, aralik: '1d', baslangic: 'gentle', secim: 'paced', gunler: seri(90, (i) => 100 + (i % 9), t0) })
    const ac = () => p14Kalibi.ac(S, k, { sembol: 'BTCUSDT', fiyat: 101, zamanMs: t0 }).durumVerisi
    it('adımın örneği alınamadı → yalnız o adım VOID, imleç yerinde, sıradaki olay bir sonraki adım', () => {
      const dv = ac()
      const kv = p14Kalibi.kismiVoid(S, turu(k, dv, t0 + 60_000), 'x', { eksikMumMs: t0 + GUN, kaynak: 'aggTrades' })!
      expect([kv.adim.durum, kv.sonIslenenMumMs, kv.adim.durumVerisi.k, kv.adim.durumVerisi.adimlar[1]!.not]).toEqual(['ACIK', t0 + 60_000, 2, 'void'])
      expect(kv.adim.dolumlar).toEqual([])
    })
    it('bitişin örneği alınamadı → null (motor bütün turu VOID eder; bitiş VOID olmaz, beklemez de)', () => {
      const dv = { ...ac(), k: 7 }
      expect(p14Kalibi.kismiVoid(S, turu(k, dv, t0 + 60_000), 'x', { eksikMumMs: dv.endAt, kaynak: 'aggTrades' })).toBeNull()
    })
    it('yol mumu alınamadı (imleç + 1 dk) → o dakika atlanır; günün son dakikasıysa o gün eksik (uydurulmaz)', () => {
      const dv = ac()
      const gunSonu = Math.ceil(t0 / GUN) * GUN - 1
      const kv = p14Kalibi.kismiVoid(S, turu(k, dv, gunSonu - 119_999), 'x', { eksikMumMs: gunSonu - 59_999 })!
      expect([kv.adim.durum, kv.sonIslenenMumMs]).toEqual(['ACIK', gunSonu - 59_999])
      expect(kv.adim.durumVerisi.gunler).toEqual(dv.gunler)
      // adım: o gün eksik pencereyle ölçülür (91 değil 90 gün)
      const a = p14Kalibi.ilerlet(S, turu(k, kv.adim.durumVerisi, gunSonu - 59_999), [ornek(t0 + GUN + 1, 101)]).durumVerisi
      const tam = p14Kalibi.ilerlet(S, turu(k, p14Kalibi.ilerlet(S, turu(k, dv, gunSonu - 119_999), [gunSonuMumu(gunSonu, 104)]).durumVerisi, gunSonu - 59_999), [ornek(t0 + GUN + 1, 101)]).durumVerisi
      expect([a.adimlar[1]!.gun, tam.adimlar[1]!.gun]).toEqual([90, 91])
    })
    it('adımda gösterge yoksa (pilot `nogauge`; açılış kapısından sonra ürün yolunda doğmaz, koruma): düz alır, hızlı almaz, not nogauge (nobuy değil)', () => {
      const dv = { ...ac(), gunler: [] as GunKapanisi[] }
      const a = p14Kalibi.ilerlet(S, turu(k, dv, null), [ornek(t0 + GUN + 1, 101)]).durumVerisi.adimlar[1]!
      expect([a.not, a.puan, a.pay, a.bUsd, a.aUsd]).toEqual(['nogauge', null, 0, 0, 1000 / 7])
    })
    it('başka boşluk (sıradaki olay ya da sıradaki dakika değil) → null', () => {
      const dv = ac()
      for (const ayrinti of [{ eksikMumMs: t0 + 2 * GUN, kaynak: 'aggTrades' }, { eksikMumMs: t0 + 5 * 60_000 }, { eksikMumMs: 'x' }, {}]) {
        expect(p14Kalibi.kismiVoid(S, turu(k, dv, t0 + 60_000), 'x', ayrinti as Herhangi)).toBeNull()
      }
      // X22 N4: imleç null iken SIRADAKİ adımın kaydı eksikse artık yalnız adım VOID (imleç null kalır); yol mumu imleçsiz → null
      expect(p14Kalibi.kismiVoid(S, turu(k, dv, null), 'x', { eksikMumMs: t0 + GUN, kaynak: 'aggTrades' })!.sonIslenenMumMs).toBeNull()
      expect(p14Kalibi.kismiVoid(S, turu(k, dv, null), 'x', { eksikMumMs: t0 + 60_000 })).toBeNull()
    })
    it('BIRAK → VOID BIRAKILDI (adım sayısıyla); plan saati bittiyse 409 WINDOW_CLOSED; başka gövde 400', () => {
      const dv = ac()
      expect(p14Kalibi.kararVer(S, turu(k, dv, null), { eylem: 'birak' }, null, t0 + 5).sonuc).toEqual({ void: 'BIRAKILDI', birakmaMs: t0 + 5, adim: 1, toplamAdim: 7 })
      expect(() => p14Kalibi.kararVer(S, turu(k, dv, null), { eylem: 'birak' }, null, dv.endAt)).toThrow(expect.objectContaining({ kod: 'WINDOW_CLOSED' }))
      expect(() => p14Kalibi.kararVer(S, turu(k, dv, null), { secim: 'now' }, null, t0 + 5)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    })
  })

  it('kip dağıtımı: kayıttaki zamana-yayma kalıbı P14 sabitleriyle P14 gövdesine gider, P06 sabitleriyle P06 (aynı nesne)', () => {
    const kayitli = trainKalipKaydi().find((x) => x.id === 'zamana-yayma')!
    expect(kayitli.dogrula).toBe(zamanaYaymaKalibi.dogrula)
    expect([zamanaYaymaKipi(S), p14KipiMi(S), p14KipiMi({})]).toEqual(['p14', true, false])
    expect(kayitli.dogrula(S, { sembol: 'BTCUSDT', tutar: 5000, adim: 30, aralik: '1d', baslangic: 'gentle', secim: 'flat', gunler: [] })).toMatchObject({ adim: 30 })
    const t0 = 1_000 * GUN
    const ek = trainKalipKaydi().find((x) => x.id === 'zamana-yayma')!
    const dv = p14Kalibi.ac(S, p14Kalibi.dogrula(S, { sembol: 'BTCUSDT', tutar: 5000, adim: 7, aralik: '1h', baslangic: 'gentle', secim: 'flat', gunler: seri(90, (i) => 100 + (i % 9), t0) }), { sembol: 'BTCUSDT', fiyat: 101, zamanMs: t0 }).durumVerisi
    expect(ek.siradakiOlayMs!(S, dv)).toBe(t0 + 36e5)
    // S-P14-2b: görünür durum + zil P14 dalından (ayrıntı `sk-train-p14-gorunur`); kapanmış tur yoksa karne null.
    expect(P14GorunurDurumSemasi.parse(ek.gorunurDurum!(S, turu({} as Herhangi, dv, null), null))).toMatchObject({ kip: 'p14', adim: 1, toplamAdim: 7, canli: null })
    expect(ek.olayZilleri!(S, null, dv).map((z) => z.cumle.anahtar)).toEqual(['train:p14.olay.adim.iki'])
    expect(ek.karne!(S, { turlar: [] } as Herhangi)).toBeNull()
    expect(ek.kararGorunur!({ sembol: 'BTCUSDT', gunler: [[1, 2]] })).toEqual({ sembol: 'BTCUSDT' })
  })

  it('S-P14-2c (K7): kart kancaları — P14 kipinde `yayma` null, `adim` = CFG_N × CFG_IV; P06 kipinde tersi; kip çözülmezse ikisi de atmaz (E4 b)', () => {
    const ek = trainKalipKaydi().find((x) => x.id === 'zamana-yayma')!
    expect([ek.kartYayma!(S), ek.kartAdim!(S)]).toEqual([null, { sayi: 30, aralik: '1d' }])
    const P06 = { FEE: s(0.001), CFG_N: s(7), CFG_IV: s('1d'), PARCALAR: s('4,7,10,14'), KUR_MUM_IV: s('1h'), KUR_MUM_N: s(24) }
    expect([ek.kartYayma!(P06), ek.kartAdim!(P06)]).toEqual([{ parca: 7, aralik: '1d' }, null])
    expect(() => [ek.kartYayma!({ ...S, PARCALAR: s('4,7') }), ek.kartAdim!({ ...S, PARCALAR: s('4,7') }), ek.kartAdim!({})]).not.toThrow()
    expect(ek.kartAdim!({ ...S, PARCALAR: s('4,7') })).toBeNull()
    // kartın anahtar kümesi dışında aralık (P14 `ARALIKLAR` 1m · 1h · 1d) → hata: anahtarsız süre yok
    expect(() => kartAdimi({ kartAdim: () => ({ sayi: 7, aralik: '4h' }) }, S)).toThrow(RangeError)
    expect(kartAdimi({ kartAdim: () => ({ sayi: 7, aralik: '1h' }) }, S)).toEqual({ sayi: 7, aralik: '1h' })
    // Onay 229 notu (4h adım anahtarı yok): P14 kodu 4h ÜRETMEZ — kip aralıkları 1m · 1h · 1d (`P14_ARALIK_MS`), 4h'li ders sabiti
    // `p14Sabitleri`nde reddedilir, kart kancası null döner (atmaz). Kart anahtar kümesi = kip aralıkları, tam.
    expect(Object.keys(P14_ARALIK_MS).sort()).toEqual([...ADIM_ARALIKLARI].sort())
    expect(() => p14Sabitleri({ ...S, ARALIKLAR: s('1m,1h,4h,1d') })).toThrow(RangeError)
    expect([ek.kartAdim!({ ...S, CFG_IV: s('4h') }), ek.kartAdim!({ ...S, ARALIKLAR: s('1m,1h,4h,1d'), CFG_IV: s('4h') })]).toEqual([null, null]) // kanca 4h üretmez, atmaz
    expect(kartAdimi(ek, { ...S, CFG_IV: s('4h') })).toBeNull() // kart üreticisi de (GET /dersler 500 olmaz)
  })

  it('gösterge `gun` hiç pencere alt sınırının (60) altında değil: 59 gün → null, 60 → gun 60 (DTO şeması sınırı dersten bağımsız; Server üretmez)', () => {
    const k = p14Sabitleri(S)
    const g = (n: number) => p14Gostergesi(seri(n, (i) => 100 + (i % 7), 1_000 * GUN), { sembol: 'BTCUSDT', fiyat: 101, zamanMs: 1_000 * GUN }, 1_000 * GUN, k)
    expect([g(59), g(60)?.gun, g(1200)?.gun]).toEqual([null, 60, 1000])
  })

  it('önizleme: gösterge sunucudan (seçili sembolün kapanmış günleri + canlı fiyat); günler yok → gösterge null; şema P14', async () => {
    const simdi = 2_000 * GUN + 5_000
    const mumlar = Array.from({ length: 100 }, (_, i): Mum => ({ openTime: (1_900 + i) * GUN, closeTime: (1_901 + i) * GUN - 1, open: 1, high: 1, low: 1, close: 100 + (i % 11), volume: 0 }))
    const b = (m: Mum[] | null, sorgu: Record<string, unknown> = {}) => ({
      sabitler: S, sorgu, simdiMs: simdi, kapanmisMumlar: async () => m, canli: async (x: string) => (x === 'BTCUSDT' ? { sembol: x, fiyat: 101, zamanMs: simdi - 500 } : null),
    })
    const o = P14OnizlemeDtoSemasi.parse(await p14Onizlemesi(b(mumlar, { adim: '14', baslangic: 'catch' })))
    const g = degerlemePuani(mumlar.map((m) => [m.closeTime, m.close] as GunKapanisi), 101, simdi, { min: 60, max: 1000 })!
    expect(o.plan).toEqual({ sembol: 'BTCUSDT', tutar: 5000, adim: 14, aralik: '1d', baslangic: 'catch' })
    expect(o.gosterge).toEqual({ puan: g.puan, bolge: gostergeBolgesi(g.puan, 25), gun: 100, pay: { gentle: hizPayi(g.puan, false, p14Sabitleri(S)), catch: hizPayi(g.puan, true, p14Sabitleri(S)) } })
    expect([o.duzUsd, o.canli.ETHUSDT, o.bitisMs]).toEqual([5000 / 14, null, simdi + 14 * GUN])
    // S-P14-2b: düz planın toplam ücreti defterin cent kuralıyla (14 × 36¢ = $5.04; pilot float $5.00 — kare 4 FEE satırı defterden, P06 d1 N6)
    expect(o.ucret).toEqual({ duz: 5.04 })
    expect((await p14Onizlemesi(b(null))).gosterge).toBeNull()
    const h = await p14Onizlemesi(b(mumlar, { parca: '7' })).catch((x) => x)
    expect([h.kod, h.http]).toEqual(['INVALID_DECISION', 400])
  })
})
