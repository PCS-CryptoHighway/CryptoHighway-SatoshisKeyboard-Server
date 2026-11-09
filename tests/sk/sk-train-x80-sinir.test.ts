/**
 * TRAIN · X80 — eşik sınırı vektörü (X13 deseni, P17 · P09 · P10 · P18). `tools/nobet/x80_sinir_mutasyon.py` 84 sınır
 * mutantının yaşayanlarını ölçtü; burada her biri tam eşitlik anında sınanır. Ürün davranışı değişmedi: testler bugünkü
 * kuralı (pilotla aynı) kilitler.
 *
 *  Eşdeğer mutantlar (test yazılamaz, gerekçe karnede): k13 (aynı dakikada ikinci `dakikaBasi` etkisiz) · r12 (`MAXO` dalına
 *  `TUR_DOLU` kapısından sonra ulaşılamaz).
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import type { DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { akisDenemeUygula, akisKartEkle, akisOlc, akisPencereHukmu, akisSabitleri } from '../../src/features/sk-train/kalip/akis'
import { denemeUygula, ikiliSabitleri, pencereMumlari } from '../../src/features/sk-train/kalip/ikili'
import { kabulHist, kabulRetDakikaBasi, kabulRetGirdisi, kabulRetIhtiyaci, kabulRetKismiVoid, kabulRetSabitleri } from '../../src/features/sk-train/kalip/kabul-ret'
import { rejimCumleGirdisi, rejimKapisi, rejimKismiVoid, rejimKonumu, rejimKutusu, rejimMumuIsle, rejimSabitleri, sahteKirilimSay } from '../../src/features/sk-train/kalip/rejim'
import type { FarkMumu } from '../../src/features/sk-train/mum.service'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const sabitler = (ders: string): DersSabitleri =>
  (JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/train/dersler/${ders}.json`), 'utf8')) as { sabitler: DersSabitleri }).sabitler
const DK = 60_000
/** Saat başına denk gelmeyen, dakika hizalı an (saat kapanışı tetiklenmesin). */
const G = 3_600_000 * 100 + DK

describe('P17 kabul-ret', () => {
  const C = kabulRetSabitleri(sabitler('p17'))
  const bolge = (ek: Herhangi = {}): Herhangi => ({
    id: 'x', n: 1, round: 1, y0: 100, y1: 101, side: 'S', atr: 2, lockT: 0, lockP: 105, wAtr: 0.5, dAtr: 0.5, turns: 0, st: 'wait', okuma: 'RET',
    ol: { fitil: null, govde1: 0, govde4: 0, ziyaret: 0, inK: 0 }, dogru: null, ...ek,
  })
  const durum = (...bolgeler: Herhangi[]): Herhangi => ({ bolgeler, sonFiyat: null, sonFiyatMs: null, kapanisSaati: null, dakikaMs: null, kilitAtr: null })

  it('EXPIRE: tam lockT + EXPIRE dakikasında bölge yaşıyor, sonraki dakikada expired ve resT = lockT + EXPIRE', () => {
    const son = G + C.EXPIRE
    const d = durum(bolge({ lockT: G }))
    kabulRetDakikaBasi(C, d, son)
    expect([d.bolgeler[0].st, d.bolgeler[0].resT]).toEqual(['wait', undefined])
    kabulRetDakikaBasi(C, d, son + DK)
    expect([d.bolgeler[0].st, d.bolgeler[0].resT]).toEqual(['expired', son])
  })

  it('işlem kaydı ihtiyacı: mum ucu tam kenarda ya da tam dönme eşiğindeyse kayıt istenir; bir adım berisinde istenmez', () => {
    const s = bolge({ side: 'S', y0: 100, y1: 101 })
    const r = bolge({ side: 'R', y0: 100, y1: 101 })
    const ihtiyac = (z: Herhangi, h: number, l: number) => kabulRetIhtiyaci(C, [z], G, h, l).length
    expect([ihtiyac(s, 105, 101), ihtiyac(s, 105, 101.5)]).toEqual([1, 0])
    expect([ihtiyac(r, 100, 95), ihtiyac(r, 99.5, 95)]).toEqual([1, 0])
    const se = { ...s, st: 'eval' }, re = { ...r, st: 'eval' }
    const uzak = C.AWAY * s.atr
    expect([ihtiyac(se, 101 + uzak, 100.5), ihtiyac(se, 101 + uzak - 0.01, 100.5)]).toEqual([1, 0])
    expect([ihtiyac(re, 100.5, 100 - uzak), ihtiyac(re, 100.5, 100 - uzak + 0.01)]).toEqual([1, 0])
  })

  it('kabulHist: bölgenin kenarına tam değen mum ve kenarda kapanış sayılır (uçlar dahil)', () => {
    const m = (high: number, low: number, close: number) => ({ open: close, high, low, close })
    expect(kabulHist(100, 101, [m(100, 99, 99.5)]).n).toBe(1)
    expect(kabulHist(100, 101, [m(102, 101, 101.5)]).n).toBe(1)
    expect(kabulHist(100, 101, [m(100.5, 99, 100)]).closes).toBe(1)
    expect(kabulHist(100, 101, [m(102, 100.5, 101)]).closes).toBe(1)
  })

  it('değme dakikasının mumu `best`e girer (openTime = touchT)', () => {
    const d = durum(bolge({ st: 'eval', touchT: G, touchP: 101, best: 0 }))
    const m: Mum = { openTime: G, open: 101, high: 101.1, low: 100.9, close: 101, volume: 0, closeTime: G + DK - 1 }
    kabulRetGirdisi(C, d, m)
    expect(d.bolgeler[0].best).toBeCloseTo(0.1, 10)
  })

  it('mum boşluğu VOID: kilidi dakikanın son milisaniyesinde olan bölge o dakikadan etkilenmez, bir önceki ms etkilenir', () => {
    const d = durum(bolge({ lockT: G + DK - 1 }), bolge({ id: 'y', n: 2, lockT: G + DK - 2 }))
    kabulRetKismiVoid(C, d, G, 'test', null)
    expect(d.bolgeler.map((z: Herhangi) => z.st)).toEqual(['wait', 'void'])
  })
})

describe('P09 rejim', () => {
  const C = rejimSabitleri(sabitler('p09'))
  const IV = C.IVMS
  const mum = (openTime: number, close = 100): Mum => ({ openTime, open: 100, high: 101, low: 99, close, volume: 1, closeTime: openTime + IV - 1 })
  const okuma = (ek: Herhangi = {}): Herhangi => ({ lockT: 0, st: 'run', ust: 110, alt: 100, atr: 2, winStart: IV, winEnd: IV * 100, k: 0, sahte: 0, disari: null, sonKapanis: null, yukseklikAtr: 1, yonPayi: 0, rejim: 'TREND', ...ek })

  it('kutu: tam BOXN mumla kurulur, bir eksikle kurulmaz', () => {
    const dizi = Array.from({ length: C.BOXN }, (_, i) => mum(i * IV))
    expect(rejimKutusu(C, dizi)).not.toBeNull()
    expect(rejimKutusu(C, dizi.slice(1))).toBeNull()
  })

  it('konum: kutunun tam kenarı içeride', () => {
    const z = okuma()
    expect([rejimKonumu(z, 100), rejimKonumu(z, 110)]).toEqual([{ yer: 'ICERIDE', atr: 0 }, { yer: 'ICERIDE', atr: 0 }])
  })

  it('sahte kırılım: dışarıdan kutunun tam kenarına dönüş içeri girmektir', () => {
    const z = okuma()
    expect([sahteKirilimSay(z, [111, 110]), sahteKirilimSay(z, [99, 100])]).toEqual([1, 1])
  })

  it('pencere yürüyüşü: kenarda kapanış içeride sayılır (sahte + 1)', () => {
    for (const [disari, kapanis] of [['u', 110], ['d', 100]] as const) {
      const z = okuma({ disari })
      rejimMumuIsle(C, [z], mum(IV, kapanis))
      expect([z.sahte, z.disari]).toEqual([1, null])
    }
  })

  it('KARAR 140 kısmi VOID: pencere [winStart, winEnd) — başı kapsar, sonu kapsamaz', () => {
    const bas = okuma(), son = okuma()
    rejimKismiVoid(C, [bas], bas.winStart, 'test')
    rejimKismiVoid(C, [son], son.winEnd, 'test')
    expect([bas.st, son.st]).toEqual(['void', 'run'])
  })

  it('SPACE: kilit anında açılan mum sayılır', () => {
    const T = IV * 1000
    const dizi = Array.from({ length: C.SPACE }, (_, i) => mum(T + i * IV))
    expect(rejimKapisi(C, [okuma({ lockT: T })], dizi).neden).not.toBe('SPACE')
  })

  it('cümle dalları: yükseklik tam NARROW dar gruptadır; yön payı tam DIRY yönlü gruptadır', () => {
    const dar = rejimCumleGirdisi(C, [okuma({ st: 'trend', yukseklikAtr: C.NARROW }), okuma({ st: 'range', yukseklikAtr: C.NARROW + 1 })])
    expect([dar.dal, dar.a, dar.b, dar.c, dar.d]).toEqual(['dar', 1, 1, 0, 1])
    const genis = C.NARROW + 1
    const yon = rejimCumleGirdisi(C, [okuma({ st: 'trend', yukseklikAtr: genis, yonPayi: C.DIRY }), okuma({ st: 'range', yukseklikAtr: genis, yonPayi: C.DIRY - 0.1 })])
    expect([yon.dal, yon.a, yon.b, yon.c, yon.d]).toEqual(['yonlu', 1, 1, 0, 1])
  })
})

describe('P10 ikili', () => {
  const C = ikiliSabitleri(sabitler('p10'))

  it('pencere süzgeci: kapanışı tam sınırda olan mum dışarıda', () => {
    const m = (closeTime: number) => ({ closeTime }) as Mum
    expect(pencereMumlari(C, [m(999), m(1000)], 1000).map((x) => x.closeTime)).toEqual([999])
  })

  it('deneme tavanı: tam DENEME_TAVANI ∧ TAVAN_MS → void; bir deneme eksikse bekler', () => {
    const x = (deneme: number): Herhangi => ({ id: 't', st: 'bekliyor', deneme, sonDenemeMs: 0, canliMs: C.TAVAN_MS, eksikSeri: null })
    const sonuc: Herhangi = { olcum: null, eksik: 'ikisi' }
    expect(denemeUygula(C, x(C.DENEME_TAVANI - 1), sonuc, C.DENEME_MS).st).toBe('void')
    expect(denemeUygula(C, x(C.DENEME_TAVANI - 2), sonuc, C.DENEME_MS).st).toBe('bekliyor')
  })
})

describe('P18 akis', () => {
  const C = akisSabitleri(sabitler('p18'))
  const W = 1_793_836_800_000
  const mum15 = (hacim: string, takerAlis: string): FarkMumu => ({ acilisMs: W, o: '100', h: '102', l: '99', c: '101', hacim, takerAlis })
  const mumlar1: FarkMumu[] = Array.from({ length: C.winMs / C.iv1Ms }, (_, i) => ({ acilisMs: W + i * C.iv1Ms, o: '100', h: '100', l: '100', c: '100', hacim: '1', takerAlis: '1' }))

  it('hacmin tamamı taker alış (tb = v) geçerli ölçü (dX = 1); tb > v bozuk mum', () => {
    expect(akisOlc(C, W, mum15('10', '10'), mumlar1, 2)?.dX).toBe(1)
    expect(akisPencereHukmu(C, mum15('10', '10'), 2)?.dX).toBe(1)
    expect(akisOlc(C, W, mum15('10', '10.5'), mumlar1, 2)).toBeNull()
    expect(akisPencereHukmu(C, mum15('10', '10.5'), 2)).toBeNull()
  })

  it('tavan: tam TRY_MAX ∧ TRY_MS → VOID; bir deneme eksikse KAYIT', () => {
    const k0 = akisKartEkle(C, { kartlar: [] }, { sym: 'BTCUSDT', W, kapandi: false, simdiMs: W + DK }).kartlar[0]!
    const k = (deneme: number) => ({ ...k0, durum: 'KAYIT' as const, deneme, ilkDenemeMs: W, sonDenemeMs: W })
    const an = W + C.tryMs
    expect(akisDenemeUygula(C, k(C.tryMax - 1), { olcu: null, canli: null }, an).durum).toBe('VOID')
    expect(akisDenemeUygula(C, k(C.tryMax - 2), { olcu: null, canli: null }, an).durum).toBe('KAYIT')
  })
})
