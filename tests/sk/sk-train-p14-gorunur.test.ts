/**
 * S-P14-2b (P14-PLAN §3 Uçlar · denetim N1 · T9) — P14 görünür durum, tur sonucu, karne, cümle ve zil; gerçek C-P14 vektörüyle.
 *
 * V · Vektör (`tests/sk/train/vektorler/p14.json`, C-P14 538): pilotun KENDİ riskOf/curveRate/yeniSefer/dolum/ozetle'si
 *     gerçek Binance verisinde (12 sefer). Server'ın saf adım fonksiyonları aynı sırayla (yeni sefer → her adım dolumu → özet)
 *     oynatılır: her adımın puanı, payı, iki planın tutarı, notu ve iki planın bütün özeti birebir. Sayılar göreli 1e-9 içinde:
 *     vektör pilotu headless Chrome'da koşturdu, test Node'da — `Math.log`/`exp` son bitte ayrışabilir (ölçüldü: ≤ 4e-15);
 *     dal, not, sayaç, null ve dizeler TAM eşit (2a fikstür testi `yakin` 9 basamak emsali).
 * M · Motor yolu: aynı seferler kalıbın kendi giriş noktalarıyla (`ac` → `ilerlet`: kampanyada kapanan günün son 1m mumu +
 *     adım örneği → bitiş). Puan girdisi günler bu kez KARAR A yolundan (açılışta okunan + kampanyada kapanan) — adım satırları
 *     ve yoldan bağımsız sonuç alanları vektörle birebir. (En kötü/en iyi an ve dip/tepe yola bağlı: vektörde yol tiki yok.)
 * K · Karne + cümle: başlık farkı defterden (cent), dal pilot `cumle()` ile aynı; her satırın şablonu `p14.json`'da iki dilde,
 *     tutucular değer anahtarlarıyla birebir. VOID adım notu (pilot `kr-void`).
 * G · Görünür durum + zil (K8) + T9 sözleşme probu (gorunurDurum · sonuc · karne şemaları `.strict()`).
 */
import fs from 'fs'
import path from 'path'

import p14 from '../../src/content/sk/train/dersler/p14.json'
import type { Mum } from '../../src/features/market/klines.service'
import type { CanliFiyat, DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { p14GorunurDurum, p14Karnesi, p14OlayZilleri, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import {
  P14_CEVRIMDISI_GECIKMESI_MS,
  gunlukKapanislar,
  p14AdimDoldur,
  p14AdimVoid,
  p14Gostergesi,
  p14IstemciTurAc,
  p14Kalibi,
  p14KayittanMi,
  p14Sabitleri,
  p14Sonucla,
  p14YeniDurum,
  type GunKapanisi,
  type P14Durumu,
  type P14IcKarari,
  type P14Sonucu,
} from '../../src/features/sk-train/kalip/zamana-yayma-p14'
import { aggTradeOrnegi, canliOrnegi } from '../../src/features/sk-train/kalip/tp-sl-tur'
import { sonKapanmisMumlar, sonKapanmisMumlarEnFazla, type MumKaynagi } from '../../src/features/sk-train/mum.service'
import { p14Cumleleri, p14DefterFarki, sablonTutuculari, type CumleSatiri, type P14CumleGirdisi } from '../../src/features/sk-train/sonuc.cumlesi'
import { CumleSatiriSemasi, P14GorunurDurumSemasi, P14KarnesiSemasi, P14SonucSemasi } from '../../src/features/sk-train/train.schema'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any

const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p14.json'), 'utf8')) as Herhangi
const SB = p14.sabitler as unknown as DersSabitleri
const S = p14Sabitleri(SB)
const SEFERLER: Herhangi[] = V.seferler
const I18N = (dil: 'en' | 'tr') => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${dil}/train.json`), 'utf8')) as Record<string, string>
const kayit = () => trainKalipKaydi().find((k) => k.id === 'zamana-yayma')!

/** Derin eşitlik; sayılar göreli 1e-9 (bkz. üst not), öteki her şey tam. Fark varsa yolu ile birlikte toEqual'a düşer. */
function yakinEsit(alinan: unknown, beklenen: unknown, yol = '$'): void {
  if (typeof beklenen === 'number' && typeof alinan === 'number') {
    if (Math.abs(alinan - beklenen) > 1e-9 * Math.max(1, Math.abs(beklenen))) expect({ yol, alinan }).toEqual({ yol, alinan: beklenen })
    return
  }
  if (Array.isArray(beklenen) && Array.isArray(alinan)) {
    expect({ yol, n: alinan.length }).toEqual({ yol, n: beklenen.length })
    beklenen.forEach((b, i) => yakinEsit(alinan[i], b, `${yol}[${i}]`))
    return
  }
  if (beklenen && typeof beklenen === 'object' && alinan && typeof alinan === 'object') {
    expect({ yol, k: Object.keys(alinan).sort() }).toEqual({ yol, k: Object.keys(beklenen).sort() })
    for (const k of Object.keys(beklenen)) yakinEsit((alinan as Record<string, unknown>)[k], (beklenen as Record<string, unknown>)[k], `${yol}.${k}`)
    return
  }
  expect({ yol, alinan }).toEqual({ yol, alinan: beklenen })
}

const karariOf = (c: Herhangi) => ({ sembol: c.sym, tutar: c.amount, adim: c.n, aralik: c.iv, baslangic: c.start, secim: c.pick })

/**
 * Pilot sırası (`yeniSefer` → her adım `dolum(r, p, T)` → `bitir(r, endP)`), Server'ın saf adım fonksiyonları + bitiş KALIBIN
 * `ilerlet`iyle. Denetim N1 (DENETIM-INIS-SP14-2a): pilot `bitir` (:499) bitiş fiyatını `isaretle`r (canlı tikleri de :734) —
 * ürün aynı kural; C-P14 üreteci `bitir` yerine `ozetle`yi doğrudan çağırdı (vektörde bitiş işareti yok). Bu yüzden en kötü/en iyi
 * an ile dip/tepe vektörden «bitiş dahil» kuralıyla beklenir (`bitisDahil`); öteki her alan vektörün kendisi.
 */
function saf(v: Herhangi): { r: P14Durumu; sonuc: P14Sonucu } {
  const r = p14YeniDurum(karariOf(v.cfg), S, v.cfg.basMs, v.adimlar[0].dolum.p)
  r.gunler = V.gunluk[v.cfg.sym] as GunKapanisi[] // puan kendisi `T < dolum anı` süzer (pilot `closesAt`), pencere son 1000
  for (const a of v.adimlar) p14AdimDoldur(r, S, a.dolum.p, a.dolum.T, 'canli')
  const son = p14Kalibi.ilerlet(SB, turu({ ...karariOf(v.cfg), gunler: [] } as P14IcKarari, r, null), [ornek(v.bitis.T, v.bitis.p, v.bitis.kaynak)])
  expect(son.durum).toBe('KAPANDI')
  return { r, sonuc: son.sonuc as unknown as P14Sonucu }
}

/** Pilot `bitir` → `isaretle(r, endP)`: iki planın bitiş neti (= `pl`) en kötü/en iyi ana, bitiş fiyatı dip/tepeye girer. */
function bitisDahil(o: Herhangi) {
  const plan = (x: Herhangi) => ({ ...x, worst: Math.min(x.worst, x.pl), best: Math.max(x.best, x.pl) })
  return { ...o, A: plan(o.A), B: plan(o.B), low: Math.min(o.low, o.endP), high: Math.max(o.high, o.endP) }
}

const ozetEsle = (o: Herhangi, p: P14Sonucu['planlar']['flat']) => ({
  avg: p.ort, qty: p.adet, cash: p.kalanNakit, final: p.sonDeger, fee: p.ucret, fills: p.dolumSayisi, gross: p.brut, pl: p.net, worst: p.enKotu, best: p.enIyi,
  ...('dry' in o ? { dry: o.dry } : {}),
})

describe('S-P14-2b · V · C-P14 vektörü (gerçek Binance, pilotun kendi fonksiyonları) = Server saf adımları, birebir', () => {
  it('vektör kapsamı: 12 sefer; ölçülemeyen yok; sabitler ders JSON\'u ile aynı', () => {
    expect(SEFERLER).toHaveLength(12)
    expect(V.olculemedi).toEqual([])
    expect(Object.values(V.kapsam).every(Boolean)).toBe(true)
    expect({ FEE: S.fee, GOSTERGE_PENCERE: [S.pencere.min, S.pencere.max], ALIM_BOLGESI: S.alimBolgesi, HIZ_EGRISI: S.egri, YETIS_KAT: S.yetisKat, MIN_DOLUM: S.minDolum, BERABERE: S.berabere })
      .toEqual(V.sabitler)
  })
  for (const v of SEFERLER) {
    it(`${v.ad}: her adım (puan · gün · pay · düz/hızlı tutar · not) ve iki planın özeti birebir`, () => {
      const { r, sonuc } = saf(v)
      yakinEsit(r.adimlar.map((a) => [a.k, a.puan, a.gun, a.pay, a.aUsd, a.bUsd, a.not]), v.adimlar.map((a: Herhangi) => [a.k, a.puan, a.pencere, a.pay, a.aP, a.bP, a.not]))
      const o = bitisDahil(v.ozet)
      yakinEsit(ozetEsle(o.A, sonuc.planlar.flat), o.A)
      yakinEsit(ozetEsle(o.B, { ...sonuc.planlar.paced, dry: sonuc.nakitTukendiAdim } as Herhangi), o.B)
      yakinEsit([sonuc.bitisFiyati, sonuc.dip, sonuc.tepe, sonuc.voidAdim, sonuc.ucuzAdim, sonuc.kayittanAdim], [o.endP, o.low, o.high, o.voids, o.cheap, o.rec])
      yakinEsit([sonuc.fark, sonuc.berabereEsigi, sonuc.onde], [v.fark, v.berabereEsigi, v.onde])
      // T9: tur sonucu (`sonucJson`) şemaya uyar (`.strict()`; fazladan alan yok)
      expect(() => P14SonucSemasi.parse(JSON.parse(JSON.stringify(sonuc)))).not.toThrow()
    })
  }
})

// ─── M · motor yolu ─────────────────────────────────────────────────────────

const ornek = (t: number, p: number, kaynak = 'canli'): Mum => ({ openTime: t, closeTime: t, open: p, high: p, low: p, close: p, volume: 0, kaynak } as Mum)
const gunSonuMumu = (T: number, c: number): Mum => ({ openTime: T - 59_999, closeTime: T, open: c, high: c, low: c, close: c, volume: 0 })
const turu = (karar: P14IcKarari, dv: P14Durumu, imlec: number | null, durum = 'ACIK') =>
  ({ kalip: 'zamana-yayma', durum, sembol: dv.sym, aralik: '1m', karar, durumVerisi: dv, acilisMumMs: null, sonIslenenMumMs: imlec, dolumlar: [], oyuncuKarari: true }) as Herhangi

/** Kalıbın giriş noktalarıyla: açılış (günler sunucudan, T < açılış) → her adımdan önce kapanan günlerin son 1m mumu + adım örneği → bitiş. */
function motor(v: Herhangi, adimSiniri = Infinity): { karar: P14IcKarari; durumlar: P14Durumu[]; son: Herhangi } {
  const gunler = V.gunluk[v.cfg.sym] as GunKapanisi[]
  const t0 = v.cfg.basMs
  const karar = p14Kalibi.dogrula(SB, { ...karariOf(v.cfg), gunler: gunler.filter(([T]) => T < t0) })
  let dv = p14Kalibi.ac(SB, karar, { sembol: v.cfg.sym, fiyat: v.adimlar[0].dolum.p, zamanMs: t0 }).durumVerisi
  const durumlar = [dv]
  let sonGun = t0
  let son: Herhangi = null
  const adimlar = v.adimlar.slice(1, Math.min(v.adimlar.length, adimSiniri))
  for (const a of adimSiniri === Infinity ? [...adimlar, null] : adimlar) {
    const t = a ? a.dolum.T : v.bitis.T
    const yeniGunler = gunler.filter(([T]) => T >= sonGun && T < t).map(([T, c]) => gunSonuMumu(T, c))
    sonGun = t
    son = p14Kalibi.ilerlet(SB, turu(karar, dv, null), [...yeniGunler, ornek(t, a ? a.dolum.p : v.bitis.p, a ? 'canli' : v.bitis.kaynak)])
    dv = son.durumVerisi
    durumlar.push(dv)
  }
  return { karar, durumlar, son }
}

describe('S-P14-2b · M · motor yolu (KARAR A: kampanyada kapanan gün = günün son 1m mumu) = vektör', () => {
  // Gösterge açılışta yoksa tur açılmaz (409, ara hâl 2) → `sol-yeni-liste` (nogauge) yalnız saf yolda.
  for (const v of SEFERLER.filter((x) => x.adimlar[0].puan !== null)) {
    it(`${v.ad}: adım satırları + yoldan bağımsız sonuç alanları birebir; KAPANDI`, () => {
      const { son } = motor(v)
      expect(son.durum).toBe('KAPANDI')
      const sonuc = son.sonuc as P14Sonucu
      yakinEsit(sonuc.adimlar.map((a) => [a.k, a.puan, a.gun, a.pay, a.aUsd, a.bUsd, a.not]), v.adimlar.map((a: Herhangi) => [a.k, a.puan, a.pencere, a.pay, a.aP, a.bP, a.not]))
      const yolsuz = (p: P14Sonucu['planlar']['flat']) => [p.ort, p.adet, p.kalanNakit, p.sonDeger, p.ucret, p.dolumSayisi, p.brut, p.net]
      const o = v.ozet
      yakinEsit(yolsuz(sonuc.planlar.flat), [o.A.avg, o.A.qty, o.A.cash, o.A.final, o.A.fee, o.A.fills, o.A.gross, o.A.pl])
      yakinEsit(yolsuz(sonuc.planlar.paced), [o.B.avg, o.B.qty, o.B.cash, o.B.final, o.B.fee, o.B.fills, o.B.gross, o.B.pl])
      yakinEsit([sonuc.nakitTukendiAdim, sonuc.ucuzAdim, sonuc.voidAdim, sonuc.fark, sonuc.onde], [o.B.dry, o.cheap, o.voids, v.fark, v.onde])
      expect(son.netP1x).toBe(sonuc.planlar[v.cfg.pick as 'flat' | 'paced'].netP1x)
      expect(() => P14SonucSemasi.parse(JSON.parse(JSON.stringify(sonuc)))).not.toThrow()
    })
  }
})

// ─── K · karne + cümle ──────────────────────────────────────────────────────

type Sablonlar = Record<'en' | 'tr', { sonucCumleleri: Record<string, string> }>
const sozlesme = (satirlar: CumleSatiri[]) => {
  for (const s of satirlar) {
    CumleSatiriSemasi.parse(s)
    for (const dil of ['en', 'tr'] as const) {
      const sablon = (p14.metin as unknown as Sablonlar)[dil].sonucCumleleri[s.anahtar]
      expect({ dil, anahtar: s.anahtar, t: typeof sablon === 'string' ? sablonTutuculari(sablon) : 'YOK' }).toEqual({ dil, anahtar: s.anahtar, t: Object.keys(s.degerler).sort() })
    }
  }
}

/** Pilot `cumle(r,d,kaz)` (:690-714) dalının ürün şablonu anahtar sırası (`p14.json` bölünmüş satırlar). */
function pilotDali(kaz: 'flat' | 'paced' | null, hicAlmadi: boolean, yumusak: boolean, pick: 'flat' | 'paced'): string[] {
  const out: string[] = hicAlmadi
    ? ['hicUcuzDemedi', 'hizliHicAlmadi', 'duzHerAdim', 'beklemekSecim']
    : kaz === 'paced' ? ['hizliOnde', 'hizliAldi', 'enAgirUcuzda', 'ortalamalar', 'halaNakitte', 'piyasaVerdi', 'duzYukseliste']
      : kaz === 'flat' ? ['duzOnde', 'hizliBekledi', 'hizliAldi', 'fiyatBeklemedi', 'ortalamalar', 'kalanNakit', 'tekBasinaKarYok']
        : ['berabere']
  out.push('enKotu', yumusak ? 'yumusatti' : 'yumusatmadi', 'ucretler', 'dolumlar', 'ucretAdim', 'ucretSonrasi', 'secimin')
  out.push(...(kaz === null ? ['netOndeYok', 'dersYol'] : kaz === pick ? ['secimOnde', 'tekSefer'] : ['piyasaLehine', 'hukumDegil']))
  return out
}

const karneAl = (sonuc: P14Sonucu) =>
  kayit().karne!(SB, { dersId: 'P14', durum: 'BITTI', baslangicP1x: 0, turlar: [{ durum: 'KAPANDI', sonuc, netP1x: sonuc.netP1x }], dersTurlari: [] } as Herhangi) as Herhangi

describe('S-P14-2b · K · karne + cümle = pilot dalları, para defterden (12 gerçek sefer)', () => {
  const dallar = new Set<string>()
  for (const v of SEFERLER) {
    it(`${v.ad}: karne şemaya uyar; başlık farkı defterden (önde = pilotun önde'si); cümle pilot dalı; şablon + tutucu iki dilde`, () => {
      const { sonuc } = saf(v)
      const plan = JSON.parse(JSON.stringify(sonuc)) as P14Sonucu
      const k = karneAl(plan)
      P14KarnesiSemasi.parse(k) // T9
      expect(k).toEqual(p14Karnesi(plan as unknown as Record<string, unknown>))
      expect(k.plan).toBe(plan)
      expect(k.puan).toBeNull()
      expect([k.netP1x, k.ucuzAdim, k.voidAdim]).toEqual([plan.planlar[v.cfg.pick as 'flat' | 'paced'].netP1x, v.ozet.cheap, 0])
      const farkP1x = plan.planlar.paced.netP1x - plan.planlar.flat.netP1x
      expect(k.defterFarki).toEqual({ farkP1x, onde: v.onde }) // 12 seferde defter dalı pilotun float dalıyla aynı (iki gerçek berabere dahil)
      const o = bitisDahil(v.ozet)
      const yumusak = Math.round((o.B.worst - o.A.worst) * 100) > 0
      const hicAlmadi = v.ozet.B.fills === 0
      const c: CumleSatiri[] = k.cumle
      expect(c.map((x) => x.anahtar)).toEqual(pilotDali(v.onde, hicAlmadi, yumusak, v.cfg.pick))
      dallar.add(hicAlmadi ? 'hicAlmadi' : String(v.onde))
      sozlesme(c)
      expect(k.not).toEqual([])
      const deger = (anahtar: string, ad: string) => c.find((x) => x.anahtar === anahtar)?.degerler[ad]
      const B = plan.planlar.paced, A = plan.planlar.flat
      const cB = { tur: 'tutar', deger: Math.round(v.ozet.B.cash * 100), ondalik: 2 }
      if (hicAlmadi) {
        expect([deger('hizliHicAlmadi', 'cB'), deger('duzHerAdim', 'aA')]).toEqual([cB, { tur: 'fiyat', deger: A.ort, ondalik: 2 }])
        yakinEsit(A.ort, v.ozet.A.avg)
      } else if (v.onde) {
        expect(deger(v.onde === 'paced' ? 'hizliOnde' : 'duzOnde', 'gap')).toEqual({ tur: 'tutar', deger: Math.abs(farkP1x), ondalik: 2 })
        expect(c.find((x) => x.anahtar === 'hizliAldi')!.degerler).toEqual({ m: { tur: 'sayi', deger: v.ozet.B.fills, ondalik: 0 }, n: { tur: 'sayi', deger: v.cfg.n, ondalik: 0 } })
        expect(c.find((x) => x.anahtar === 'ortalamalar')!.degerler).toEqual({ aB: { tur: 'fiyat', deger: B.ort, ondalik: 2 }, aA: { tur: 'fiyat', deger: A.ort, ondalik: 2 } })
        yakinEsit([B.ort, A.ort], [v.ozet.B.avg, v.ozet.A.avg])
        expect(deger(v.onde === 'paced' ? 'halaNakitte' : 'kalanNakit', 'cB')).toEqual(cB)
      } else {
        expect(c.find((x) => x.anahtar === 'berabere')!.degerler).toEqual({ gap: { tur: 'tutar', deger: Math.abs(farkP1x), ondalik: 2 }, amt: { tur: 'tutar', deger: v.cfg.amount * 100, ondalik: 0 } })
      }
      expect(c.find((x) => x.anahtar === 'enKotu')!.degerler).toEqual({ wB: { tur: 'para', deger: Math.round(o.B.worst * 100), ondalik: 2 }, wA: { tur: 'para', deger: Math.round(o.A.worst * 100), ondalik: 2 } })
      expect(c.find((x) => x.anahtar === 'ucretler')!.degerler).toEqual({ fA: { tur: 'para', deger: -A.ucretP1x, ondalik: 2 }, fB: { tur: 'para', deger: -B.ucretP1x, ondalik: 2 } })
      expect(c.find((x) => x.anahtar === 'dolumlar')!.degerler).toEqual({ nA: { tur: 'sayi', deger: v.ozet.A.fills, ondalik: 0 }, nB: { tur: 'sayi', deger: v.ozet.B.fills, ondalik: 0 } })
      expect(deger('secimin', 'pick')).toEqual({ tur: 'plan', deger: v.cfg.pick, ondalik: 0 })
      if (v.onde && v.onde !== v.cfg.pick) expect(deger('piyasaLehine', 'fav')).toEqual({ tur: 'plan', deger: v.onde, ondalik: 0 })
      // Ücret satırı defterin dolum başına cent'i (karne FEE satırıyla aynı); pilotun float ücretiyle en çok yarım cent × dolum farkı.
      expect(Math.abs(A.ucretP1x - v.ozet.A.fee * 100)).toBeLessThanOrEqual(0.5 * v.ozet.A.fills + 1e-9)
    })
  }
  it('sınırlar: |defter farkı| = berabere eşiği (cent) → önde yok, bir cent fazlası önde; en kötü anlar cent\'te eşitse «yumuşatmadı» (pilot `r2(…) > 0`)', () => {
    const ozet = (netP1x: number, enKotu: number) => ({ ort: 100, enKotu, dolumSayisi: 3, ucretP1x: 30, netP1x, kalanNakit: 0 })
    const g = (fA: number, fB: number, wA: number, wB: number): P14CumleGirdisi =>
      ({ plan: { tutar: 1000, secim: 'flat' }, berabereEsigi: 1, adimSayisi: 7, voidAdim: 0, planlar: { flat: ozet(fA, wA), paced: ozet(fB, wB) } })
    expect([p14DefterFarki(g(0, 100, -5, -5)), p14DefterFarki(g(0, -100, -5, -5))]).toEqual([{ farkP1x: 100, onde: null }, { farkP1x: -100, onde: null }])
    expect([p14DefterFarki(g(0, 101, -5, -5)).onde, p14DefterFarki(g(0, -101, -5, -5)).onde]).toEqual(['paced', 'flat'])
    const yumusak = (wA: number, wB: number) => p14Cumleleri(g(0, 0, wA, wB)).find((x) => x.anahtar.startsWith('yumusat'))!.anahtar
    expect([yumusak(-5, -5), yumusak(-5.004, -5), yumusak(-5.006, -5), yumusak(-5, -5.006)]).toEqual(['yumusatmadi', 'yumusatmadi', 'yumusatti', 'yumusatmadi'])
  })

  it('vektör bütün cümle dallarını açar: hızlı hiç almadı · hızlı önde · düz önde · berabere', () => {
    expect([...dallar].sort()).toEqual(['flat', 'hicAlmadi', 'null', 'paced'])
  })

  it('VOID adım: karne notu pilot `kr-void` (iki satır, v = VOID adım sayısı); şablonlar iki dilde; VOID yoksa not boş', () => {
    const v = SEFERLER.find((x) => x.ad === 'sol-yetis-7x1d-0827')!
    const r = p14YeniDurum(karariOf(v.cfg), S, v.cfg.basMs, v.adimlar[0].dolum.p)
    r.gunler = V.gunluk[v.cfg.sym]
    v.adimlar.forEach((a: Herhangi, i: number) => (i === 3 || i === 5 ? p14AdimVoid(r) : p14AdimDoldur(r, S, a.dolum.p, a.dolum.T, 'canli')))
    const k = karneAl(JSON.parse(JSON.stringify(p14Sonucla(r, v.bitis.p, v.bitis.T, 'aggTrade', S))))
    P14KarnesiSemasi.parse(k)
    expect(k.voidAdim).toBe(2)
    expect(k.not).toEqual([{ anahtar: 'voidAdim', degerler: { v: { tur: 'sayi', deger: 2, ondalik: 0 } } }, { anahtar: 'voidNakit', degerler: {} }])
    sozlesme(k.not)
    expect(k.plan.adimlar.filter((a: Herhangi) => a.not === 'void').map((a: Herhangi) => [a.k, a.t, a.p, a.kaynak, a.aUsd, a.bUsd])).toEqual([[3, null, null, 'void', 0, 0], [5, null, null, 'void', 0, 0]])
  })

  it('karne yalnız KAPANDI turdan; VOID (BIRAK) seferde null; şemaya uymayan sonuç karneye geçmez', () => {
    const { sonuc } = saf(SEFERLER[0])
    const g = (turlar: Herhangi[]) => kayit().karne!(SB, { dersId: 'P14', durum: 'VOID', baslangicP1x: 0, turlar, dersTurlari: [] } as Herhangi)
    expect(g([{ durum: 'VOID', sonuc: { void: 'BIRAKILDI' }, netP1x: null }])).toBeNull()
    expect(() => g([{ durum: 'KAPANDI', sonuc: { ...JSON.parse(JSON.stringify(sonuc)), fazla: 1 }, netP1x: 0 }])).toThrow()
  })
})

// ─── G · görünür durum + zil + T9 ───────────────────────────────────────────

describe('S-P14-2b · G · görünür durum (pilot kare 3) + zil (K8) + T9', () => {
  const v = SEFERLER.find((x) => x.ad === 'sol-ucuz-yetis-30x1d')!
  const { durumlar } = motor(v, 12) // 12 adım işlendi, tur açık
  const dv = durumlar[durumlar.length - 1]!
  const canli: CanliFiyat = { sembol: v.cfg.sym, fiyat: 80, zamanMs: v.adimlar[11].dolum.T + 3_600_000 }

  it('açık tur + canlı fiyat: şemaya uyar; tablo sunucunun durumundan (kalan nakit, ücret defterden; değer/net canlıdan); gösterge turun günleriyle', () => {
    const g = p14GorunurDurum(SB, dv, canli, true)
    expect(P14GorunurDurumSemasi.parse(g)).toEqual(g)
    expect([g.adim, g.toplamAdim, g.siradakiAdimMs, g.turBitisMs, g.planBitisMs]).toEqual([12, 30, v.cfg.basMs + 12 * 864e5, null, v.cfg.bitisMs])
    expect(g.adimlar).toHaveLength(12)
    yakinEsit(g.adimlar.map((a) => [a.puan, a.pay, a.not]), v.adimlar.slice(0, 12).map((a: Herhangi) => [a.puan, a.pay, a.not]))
    expect(g.adimlar.map((a) => [a.k, a.planMs, a.zamanMs, a.fiyat, a.kaynak, a.puan, a.gun, a.pay, a.not])).toEqual(dv.adimlar.map((a) => [a.k, a.planMs, a.t, a.p, a.kaynak, a.puan, a.gun, a.pay, a.not]))
    expect(g.adimlar.map((a) => [a.aP1x, a.bP1x])).toEqual(v.adimlar.slice(0, 12).map((a: Herhangi) => [Math.round(a.aP * 100), Math.round(a.bP * 100)]))
    for (const [ad, pl] of [['flat', dv.A], ['paced', dv.B]] as const) {
      const sat = g.planlar[ad]
      const deger = pl.qty * 80 + (dv.amount - pl.spent)
      expect(sat).toEqual({
        ort: (pl.spent + pl.fee) / pl.qty, adet: pl.qty, kalanP1x: Math.round((dv.amount - pl.spent) * 100), ucretP1x: pl.fills.reduce((a, f) => a + f.ucretP1x, 0),
        deger, net: deger - dv.amount - pl.fee, enKotu: pl.worst, enIyi: pl.best, dolumSayisi: pl.fills.length,
      })
    }
    expect(g.fark).toBe(g.planlar.paced.net! - g.planlar.flat.net!)
    expect(g.gosterge).toEqual(p14Gostergesi(dv.gunler, canli, canli.zamanMs, S))
    expect(g.gosterge!.gun).toBe(1000)
    expect([g.dip, g.tepe]).toEqual([Math.min(dv.low, 80), Math.max(dv.high, 80)])
    expect(g.grafik).toEqual({ aralik: '1h', baslangicMs: v.cfg.basMs })
    expect(g.canli).toEqual({ fiyat: 80, zamanMs: canli.zamanMs })
  })

  it('canlı yok / başka sembol / tur bitti: değer, net, fark, gösterge ve canlı null; iskelet aynı', () => {
    for (const [c, acik] of [[null, true], [{ ...canli, sembol: 'BTCUSDT' }, true], [canli, false]] as const) {
      const g = p14GorunurDurum(SB, dv, c, acik, acik ? null : 1_790_000_000_000)
      P14GorunurDurumSemasi.parse(g)
      expect([g.fark, g.gosterge, g.canli, g.planlar.flat.deger, g.planlar.paced.net]).toEqual([null, null, null, null, null])
      expect([g.dip, g.tepe, g.adimlar.length]).toEqual([dv.low, dv.high, 12])
      expect(g.turBitisMs).toBe(acik ? null : 1_790_000_000_000)
    }
  })

  it('bütün adımlar işlenince sıradaki adım null; nakit tükenince adım dolu; kalıp eki dağıtımı P14 görünür durumunu verir', () => {
    const tam = motor(v).durumlar
    const bitmeden = tam[tam.length - 2]!
    const g = p14GorunurDurum(SB, bitmeden, canli, true)
    expect([g.adim, g.siradakiAdimMs, g.nakitTukendiAdim]).toEqual([30, null, v.ozet.B.dry])
    expect(g.adimlar.filter((a) => a.not === 'dry').map((a) => a.k)[0]).toBe(v.ozet.B.dry)
    const ek = kayit().gorunurDurum!(SB, { durum: 'ACIK', durumVerisi: dv, kapandiMs: null } as Herhangi, canli)
    expect(ek).toEqual(p14GorunurDurum(SB, dv, canli, true))
  })

  it('X35 · KARAR 61: «kayıt» bayrağı, defter sayacı ve OFFLINE satır anı sunucudan; istemci `kaynak`ı yorumlamaz, satır saymaz', () => {
    const kopya = structuredClone(dv) as P14Durumu
    // gerçek üretim biçimleri (X35-d1): kayıt `aggTradeOrnegi` → `gecmis-aggTrades:<a>`; canlı `canliOrnegi` → `canli-1s`; P06 `aggTrade:<id>`
    const kayitOrnegi = aggTradeOrnegi({ a: 42, p: '80.5', q: '1', T: dv.startAt }).kaynak
    const canliKaynak = canliOrnegi(dv.startAt, 80.5).kaynak
    expect([kayitOrnegi, canliKaynak]).toEqual(['gecmis-aggTrades:42', 'canli-1s'])
    const kaynaklar = [kayitOrnegi, canliKaynak, 'void', 'xaggTrade:1', 'aggTrade:7', 'aggTrade']
    kopya.adimlar.forEach((a, i) => { a.kaynak = kaynaklar[i % kaynaklar.length]! })
    kopya.adimlar[2]!.not = 'void'
    kopya.adimlar[7]!.not = 'void'
    const g = p14GorunurDurum(SB, kopya, canli, true)
    P14GorunurDurumSemasi.parse(g)
    expect(g.adimlar.map((a) => a.kayit)).toEqual(kopya.adimlar.map((_, i) => [true, false, false, false, true, false][i % 6]))
    expect(g.adimlar.map((a) => a.kayit)).toEqual(kopya.adimlar.map((a) => p14KayittanMi(a.kaynak)))
    expect(g.defterSayaci).toEqual({ adim: 12, void: 2 })
    // tek kural: karnenin kayittanAdim sayacı satır bayraklarının toplamı
    expect(p14Sonucla(kopya, 80, kopya.endAt, 'canli', S).kayittanAdim).toBe(g.adimlar.filter((a) => a.kayit).length)
    expect(g.adimlar.filter((a) => a.kayit).length).toBe(4) // 12 satır × (gecmis-aggTrades + aggTrade:) / 6
    // karne: gerçek kayıt biçimli bir adım karnenin kayıttan sayacına girer, canlı girmez
    const karneKopya = structuredClone(dv) as P14Durumu
    karneKopya.adimlar.forEach((a, i) => { a.kaynak = i === 3 ? kayitOrnegi : canliKaynak })
    expect(p14Sonucla(karneKopya, 80, karneKopya.endAt, 'canli-1s', S).kayittanAdim).toBe(1)
    // OFFLINE satır anı = bekleyen olay + 60 sn (pilot :591); canlı fiyattan bağımsız; tur bitince null
    expect(P14_CEVRIMDISI_GECIKMESI_MS).toBe(60_000)
    expect(g.cevrimdisiSatirMs).toBe(g.siradakiAdimMs! + 60_000)
    expect(p14GorunurDurum(SB, kopya, null, true).cevrimdisiSatirMs).toBe(g.cevrimdisiSatirMs)
    expect(p14GorunurDurum(SB, kopya, canli, false, 1_790_000_000_000).cevrimdisiSatirMs).toBeNull()
    const tam = motor(v).durumlar
    const sonAdim = p14GorunurDurum(SB, tam[tam.length - 2]!, null, true)
    expect([sonAdim.siradakiAdimMs, sonAdim.cevrimdisiSatirMs]).toEqual([null, v.cfg.bitisMs + 60_000])
    expect(sonAdim.defterSayaci).toEqual({ adim: 30, void: v.ozet.voids })
    // boş defter: sayaç 0 · 0
    const bos = { ...structuredClone(dv), adimlar: [] } as P14Durumu
    expect(p14GorunurDurum(SB, bos, null, true).defterSayaci).toEqual({ adim: 0, void: 0 })
  })

  it('zil (K8): adım başına tek kayıt; hızlı aldıysa «iki plan aldı», almadıysa «yalnız düz aldı», VOID «kayıt yok»; açılış adımı zil değil', () => {
    const tumu = durumlar.slice(1).flatMap((d, i) => p14OlayZilleri(durumlar[i], d))
    expect(tumu.map((z) => z.olay)).toEqual(Array.from({ length: 11 }, (_, i) => `adim:${i + 2}`))
    for (const z of tumu) {
      const a = dv.adimlar[Number(z.veri!.adim) - 1]!
      expect(z.cumle).toEqual({
        anahtar: a.bUsd > 0 ? 'train:p14.olay.adim.iki' : 'train:p14.olay.adim.duz',
        degerler: { p1: { tur: 'sayi', deger: a.k + 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 30, ondalik: 0 }, p3: { tur: 'fiyat', deger: a.p, ondalik: 2 } },
      })
      expect(z.anMs).toBe(a.t)
    }
    // Hızlı almayan adım (sol-ucuz-yetis-60x1d: nobuy) ve VOID adım
    const n = SEFERLER.find((x) => x.ad === 'sol-ucuz-yetis-60x1d')!
    const ds = motor(n).durumlar
    const zil = ds.slice(1).flatMap((d, i) => p14OlayZilleri(ds[i], d))
    const nobuy = n.adimlar.findIndex((a: Herhangi) => a.not === 'nobuy')
    expect(zil.find((z) => z.olay === `adim:${nobuy + 1}`)!.cumle.anahtar).toBe('train:p14.olay.adim.duz')
    const once = ds[3]!
    const sonra = p14Kalibi.kismiVoid(SB, turu(null as Herhangi, once, once.startAt + 1), 'market-data-unavailable', { eksikMumMs: once.startAt + once.k * once.ivMs, kaynak: 'aggTrades' })!
    const vz = p14OlayZilleri(once, sonra.adim.durumVerisi)
    expect(vz).toEqual([{ olay: `adim:${once.k + 1}`, anMs: once.startAt + once.k * once.ivMs, cumle: { anahtar: 'train:p14.olay.adim.void', degerler: { p1: { tur: 'sayi', deger: once.k + 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 60, ondalik: 0 } } }, veri: { adim: String(once.k + 1), toplamAdim: '60' } }])
    expect(kayit().olayZilleri!(SB, durumlar[0], durumlar[1])).toEqual(p14OlayZilleri(durumlar[0], durumlar[1]))
  })

  it('zil sözleri iki dilde katalogda; tutucular cümlenin değer anahtarlarıyla birebir', () => {
    const EN = I18N('en'), TR = I18N('tr')
    const tut = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()
    for (const [k, beklenen] of [['p14.olay.adim.iki', ['p1', 'p2', 'p3']], ['p14.olay.adim.duz', ['p1', 'p2', 'p3']], ['p14.olay.adim.void', ['p1', 'p2']]] as const) {
      expect([k, tut(EN[k]!), tut(TR[k]!)]).toEqual([k, beklenen, beklenen])
    }
  })
})

// ─── B · beyanlar (DENETIM-INIS-SP14-2a N3 · N4; DURUM) ──────────────────────

describe('X22 · N3 kısa geçmişli sembol + N4 imleçsiz adım VOID (S-P14-2b beyanları kapandı)', () => {
  const G = 864e5
  const sym = 'BTCUSDT'
  const gunluk = V.gunluk[sym] as GunKapanisi[] // gerçek Binance 1d kapanışları
  const tumMumlar: Mum[] = gunluk.map(([T, c]) => ({ openTime: T - G + 1, closeTime: T, open: c, high: c, low: c, close: c, volume: 0 }))
  const simdi = gunluk[gunluk.length - 1]![0] + 1 + 3_600_000 // son gün kapandıktan 1 sa sonra
  /** Binance `klines` gibi: `startTime`tan sonraki İLK var olan mumdan başlar (listeleme öncesi mum yok); `delik` = kayıtta boşluk. */
  const kaynakOf = (listeleme: number, delik: number | null = null, istekler: unknown[] = []): MumKaynagi => ({
    getir: async (s, iv, bas, limit) => {
      istekler.push([s, iv, bas, limit])
      return tumMumlar.filter((m) => m.openTime >= Math.max(bas, listeleme) && m.openTime !== delik).slice(0, limit)
    },
  })
  const son = tumMumlar[tumMumlar.length - 1]!
  const gunOnce = (n: number) => son.openTime - (n - 1) * G // son n günün ilk mumu

  it('N3 · tam geçmiş (≥ 1000 gün): sonKapanmisMumlar ile birebir; X49: tek istek', async () => {
    expect(gunluk.length).toBeGreaterThanOrEqual(1000)
    const ist: unknown[] = []
    const r = await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(0, null, ist))
    expect(r).toEqual(await sonKapanmisMumlar(sym, '1d', 1000, simdi, kaynakOf(0)))
    expect([r!.length, ist]).toEqual([1000, [[sym, '1d', gunOnce(1000), 1000]]])
  })

  it('N3 · 100 günlük sembol: listelemeden bu yana 100 gerçek gün, X49: TEK istek; tur açılır, gösterge 100 günle (pilot gibi)', async () => {
    const ist: unknown[] = []
    const r = (await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(gunOnce(100), null, ist)))!
    expect(ist).toHaveLength(1)
    expect([r.length, r[0]!.openTime, r[99]!.openTime]).toEqual([100, gunOnce(100), son.openTime])
    expect(r.every((m, i) => i === 0 || m.openTime - r[i - 1]!.openTime === G)).toBe(true)
    const istenen: unknown[] = []
    const govde = { sembol: sym, tutar: 5000, adim: 7, aralik: '1d', baslangic: 'gentle', secim: 'flat' }
    const e = await p14IstemciTurAc({
      sabitler: SB, karar: govde, simdiMs: simdi,
      kapanmisMumlar: (s, iv, n, kisa) => (istenen.push([s, iv, n, kisa]), sonKapanmisMumlarEnFazla(s, iv, n, simdi, kaynakOf(gunOnce(100)))),
    })
    expect(istenen).toEqual([[sym, '1d', 1000, true]])
    expect(e.karar.gunler).toEqual(gunlukKapanislar(r, simdi))
    expect(p14Gostergesi(e.karar.gunler, { sembol: sym, fiyat: son.close, zamanMs: simdi }, simdi, S)!.gun).toBe(100)
  })

  it('N3 · sınırlar: 60 gün açılır; 59 gün gerçek mumlarla döner ama P14 409 GOSTERGE_YOK, X49: ayrıntıda gerçek gün 59; delik / kaynak düşer / son mum yok → null', async () => {
    expect((await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(gunOnce(60))))!.length).toBe(60)
    expect((await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(gunOnce(59))))!.length).toBe(59)
    const govde = { sembol: sym, tutar: 5000, adim: 7, aralik: '1d', baslangic: 'gentle', secim: 'flat' }
    const ac = (k: MumKaynagi) => p14IstemciTurAc({ sabitler: SB, karar: govde, simdiMs: simdi, kapanmisMumlar: (s, iv, n) => sonKapanmisMumlarEnFazla(s, iv, n, simdi, k) }).catch((x) => x)
    const h = await ac(kaynakOf(gunOnce(59)))
    expect([h.kod, h.ayrinti.neden, h.ayrinti.gun]).toEqual(['MARKET_OFFLINE', 'GOSTERGE_YOK', 59])
    const h0 = await ac({ getir: async () => null }) // okunamadı: gün sayısı yok → 0
    expect([h0.kod, h0.ayrinti.neden, h0.ayrinti.gun]).toEqual(['MARKET_OFFLINE', 'GOSTERGE_YOK', 0])
    expect(p14Gostergesi(gunlukKapanislar((await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(gunOnce(59))))!, simdi), { sembol: sym, fiyat: son.close, zamanMs: simdi }, simdi, S)).toBeNull()
    expect(await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(gunOnce(100), gunOnce(50)))).toBeNull() // kısa geçmişte delik
    expect(await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(0, gunOnce(500)))).toBeNull() // tam geçmişte delik: kısalmaz
    expect(await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, kaynakOf(0, son.openTime))).toBeNull() // son hazır mum yok
    expect(await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, { getir: async () => null })).toBeNull()
    expect(await sonKapanmisMumlarEnFazla(sym, '1d', 1000, simdi, { getir: async () => [] })).toBeNull()
    await expect(sonKapanmisMumlarEnFazla(sym, '1d', 0, simdi, kaynakOf(0))).rejects.toThrow(RangeError)
    await expect(sonKapanmisMumlarEnFazla(sym, '1d', 1001, simdi, kaynakOf(0))).rejects.toThrow(RangeError)
  })

  it('N4 · imleç null iken ilk adımın kaydı tavana takıldı: yalnız adım VOID, imleç null kalır (işlenmemiş mum yazılmaz); bellek motoru imleci değiştirmez', () => {
    const v = SEFERLER.find((x) => x.ad === 'btc-orta-yumusak-14x1m')!
    const karar = p14Kalibi.dogrula(SB, { ...karariOf(v.cfg), gunler: (V.gunluk[v.cfg.sym] as GunKapanisi[]).filter(([T]) => T < v.cfg.basMs) })
    const dv = p14Kalibi.ac(SB, karar, { sembol: v.cfg.sym, fiyat: v.adimlar[0].dolum.p, zamanMs: v.cfg.basMs }).durumVerisi
    const ayrinti = { eksikMumMs: dv.startAt + dv.ivMs, kaynak: 'aggTrades' }
    const k = p14Kalibi.kismiVoid(SB, turu(karar, dv, null), 'market-data-unavailable', ayrinti)!
    expect([k.sonIslenenMumMs, k.adim.durum, k.adim.durumVerisi.k, k.adim.durumVerisi.adimlar[1]!.not, k.adim.dolumlar]).toEqual([null, 'ACIK', 2, 'void', []])
    expect(dv.k).toBe(1) // girdi değişmedi
    const imlecli = p14Kalibi.kismiVoid(SB, turu(karar, dv, dv.startAt), 'market-data-unavailable', ayrinti)!
    expect([imlecli.sonIslenenMumMs, imlecli.adim.durumVerisi.adimlar[1]!.not]).toEqual([dv.startAt, 'void'])
    // adım dışı eksik (bitiş, yanlış an) imleçsiz de bütün tur VOID (null) kalır
    expect(p14Kalibi.kismiVoid(SB, turu(karar, dv, null), 'x', { eksikMumMs: dv.startAt + 2 * dv.ivMs, kaynak: 'aggTrades' })).toBeNull()
  })
})
