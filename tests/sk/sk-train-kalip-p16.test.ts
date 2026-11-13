/**
 * TRAIN · S-P16-2 — kalıp `itki` (P16) saf kuralı + kayıt eki (sahte okuyucu). P16-PLAN-2026-11-06 §3 kabul S-P16-2.
 * Pilot birim vakaları (elle hesaplanabilir sentetik mumlar; ürün verisi DEĞİL). C-P16 vektörüyle birebir sınama (kabul a):
 * `sk-train-p16-vektor.test.ts`.
 *
 *  O — ölçü: ATR tam ATR_LOOK dilimi (itki hariç) · delikli pencere null (atmaz) · şart üçlüsü.
 *  S — sınıf: DOGRUDAN · GERI_TEST · DINLENME · BASARISIZ · KARARSIZ · aşağı ayna · eksik mum null; piyasa yolları deliği atlar.
 *  K — kalıp: açılış (son an = canlı + 60 sn, K4) · dört yol seçimi · artımlı ilerlet · seçimsiz YOK · KARARSIZ sayılır ·
 *      K5 netP1x 0 · delik VOID nodata · kapı (E1) · sefer tamam · karne + tembel · cümle.
 *  E — ek: sefer `hedefTur` null · kart `itki` · istemci kapıları · önizleme/nöbet (kapanış başına bir okuma, «bu mum» openTime).
 */
import type { Mum } from '../../src/features/market/klines.service'
import { wilderAtr } from '../../src/features/sk-train/atr'
import type { CanliFiyat, DersSabitleri, TurGorunumu } from '../../src/features/sk-train/kalip.arayuz'
import {
  itkiAcilabilirMi,
  itkiKalibi,
  itkiKarnesi,
  itkiMi,
  itkiOlc,
  itkiSabitleri,
  itkiSinifi,
  piyasaPayi,
  piyasaYollari,
  tembelOlcut,
  type ItkiAcilisi,
  type ItkiDurumu,
} from '../../src/features/sk-train/kalip/itki'
import { itkiEkiKur, kartItkisi, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { P16_SPOT_TAVANI, SPOT_BEKLE_ANAHTARI, acikMumSatiri, p16BellekleriniSil, spotAgirlikAnahtari, varsayilanP16Okuyuculari, type P16Okuyuculari } from '../../src/features/sk-train/p16.okuma'
import { p16Cumleleri } from '../../src/features/sk-train/sonuc.cumlesi'
import { turOlayiPushMetni } from '../../src/features/sk-train/sunucu.isleri'
import { ItkiGorunurDurumSemasi, ItkiKarnesiSemasi, ItkiOnizlemeDtoSemasi, ItkiSonucSemasi, P16IzlemeSemasi } from '../../src/features/sk-train/train.schema'

const IV = 15 * 60_000
const T0 = 1793836800000 - 200 * IV
const iz = (deger: unknown) => ({ deger, kaynakIzi: 'EP0VR6DF' })
const S = {
  IV: iz('15m'), ATR_N: iz(14), ATR_LOOK: iz(100), RANGE_K: iz(1.5), VOL_N: iz(20), VOL_K: iz(1), BODY_MIN: iz(0.7), M: iz(12),
  CALL_S: iz(60), ROUND: iz(6), SYMS: iz('BTCUSDT,ETHUSDT,SOLUSDT'), PIYASA_PENCERESI: iz(400),
} as unknown as DersSabitleri
const C = itkiSabitleri(S)
// S-P16-3 (546 notu, seçenek a): M ≥ 2 — 1 mumluk yol penceresi ders tanımına aykırı (çoğul söz «12 mumda» M ≥ 2 varsayar)
it('sabitler: M = 1 reddedilir (RangeError), M = 2 kabul', () => {
  expect(() => itkiSabitleri({ ...S, M: iz(1) } as DersSabitleri)).toThrow(RangeError)
  expect(itkiSabitleri({ ...S, M: iz(2) } as DersSabitleri).m).toBe(2)
})

const mum = (i: number, o: number, h: number, l: number, c: number, v = 1): Mum => ({ openTime: T0 + i * IV, open: o, high: h, low: l, close: c, volume: v, closeTime: T0 + (i + 1) * IV - 1 })
/** 120 sakin mum (TR ≈ 1) + i=120 yukarı itki (aralık 3,3 · gövde 3,0 · hacim 3). */
const sakin = (n = 120) => Array.from({ length: n }, (_, i) => mum(i, 100, 100.5, 99.5, 100))
const ITKI = mum(120, 100, 103.2, 99.9, 103, 3)
const sonra = (kapanislar: number[]) => kapanislar.map((c, j) => mum(121 + j, 103, Math.max(103, c) + 0.1, Math.min(103, c) - 0.1, c))
const E = { itkiMumMs: ITKI.openTime, yon: 1 as const, ust: 103.2, alt: 99.9, kapanis: 103 }

describe('O · ölçü (pilot measure :422)', () => {
  it('ATR = Wilder(14) TAM ATR_LOOK dilimi (itki hariç); hacim ort. önceki 20; üç şart → itki', () => {
    const k = [...sakin(), ITKI]
    const o = itkiOlc(C, k, 120)!
    expect(o.atr).toBe(wilderAtr(k.slice(20, 120), 14))
    expect([o.ortHacim, o.yon, o.aralikBirim > 1.5, o.hacimKati, Math.round(o.govde * 1000)]).toEqual([1, 1, true, 3, 909])
    expect(itkiMi(C, o)).toBe(true)
    expect(itkiMi(C, itkiOlc(C, [...sakin(), mum(120, 100, 103.2, 99.9, 103, 1)], 120))).toBe(false) // hacim ort. üstü değil
    expect(itkiMi(C, itkiOlc(C, [...sakin(), mum(120, 100, 103.2, 99.9, 101, 3)], 120))).toBe(false) // gövde < %70
  })
  it('delikli pencere / yetersiz geçmiş → null (atmaz)', () => {
    const k = [...sakin(), ITKI]
    expect(itkiOlc(C, k, 99)).toBeNull()
    const delik = [...k.slice(0, 50), ...k.slice(51)]
    expect(itkiOlc(C, delik, delik.length - 1)).toBeNull()
    // ATR dilimi ile itki mumu ARASINDA delik (dilim kendi içinde deliksiz): yine null
    const oncesi = [...sakin(), mum(121, 100, 103.2, 99.9, 103, 3)].filter((_, i) => i !== 119)
    expect(itkiOlc(C, oncesi, oncesi.length - 1)).toBeNull()
    // ATR diliminin İLK aralığında delik (mumlar[i−ATR_LOOK] ↔ [i−ATR_LOOK+1]): null — `wilderAtr` dilimin ardışıklığını da denetler
    // (atr.ts:54), `itkiOlc` döngüsünün dilim içi çiftleri onun tekrarı (P16-vektör: döngüyü bir mum geç başlatan mutant eşdeğer).
    const ilkAralik = k.map((m, i) => (i <= 120 - C.atrLook ? { ...m, openTime: m.openTime - IV, closeTime: m.closeTime - IV } : m))
    expect([itkiOlc(C, k, 120) !== null, itkiOlc(C, ilkAralik, 120)]).toEqual([true, null])
  })
})

describe('S · dört yol (pilot classify :434)', () => {
  const yol = (k: number[]) => itkiSinifi(C, sonra(k), E)
  it('DOGRUDAN · GERI_TEST · DINLENME · BASARISIZ · KARARSIZ; eksik mum → null', () => {
    expect(yol([103.5])).toEqual({ sonraki: 1, yol: 'DOGRUDAN', j: 1 })
    expect(yol([102.5, 103.5])).toEqual({ sonraki: 2, yol: 'GERI_TEST', j: 2 })
    expect(yol([103.1, 103.5])).toEqual({ sonraki: 2, yol: 'DINLENME', j: 2 })
    expect(yol([103.1, 99.5])).toEqual({ sonraki: 2, yol: 'BASARISIZ', j: 2 })
    expect(yol(Array(12).fill(103.1))).toEqual({ sonraki: 12, yol: 'KARARSIZ', j: 12 }) // pilot `j: M`
    expect(yol([103.1, 103.1])).toEqual({ sonraki: 2, yol: null, j: null })
  })
  it('aşağı itki aynası: kapanış < alt devam, > üst başarısız, > kapanış gövdeye iniş', () => {
    const e = { itkiMumMs: ITKI.openTime, yon: -1 as const, ust: 100.1, alt: 96.8, kapanis: 97 }
    const k = (c: number[]) => c.map((x, j) => mum(121 + j, 97, Math.max(97, x) + 0.1, Math.min(97, x) - 0.1, x))
    expect(itkiSinifi(C, k([96.5]), e).yol).toBe('DOGRUDAN')
    expect(itkiSinifi(C, k([97.5, 96.5]), e).yol).toBe('GERI_TEST')
    expect(itkiSinifi(C, k([100.5]), e).yol).toBe('BASARISIZ')
  })
  it('piyasa yolları: puan penceresinde delik → o itki düşer; sonrası henüz yok → bekleyen', () => {
    const tam = [...sakin(), ITKI, ...sonra([103.5])]
    expect(piyasaYollari(C, tam).DOGRUDAN).toBe(1)
    const bekleyen = [...sakin(), ITKI, ...sonra([103.1])]
    expect([piyasaYollari(C, bekleyen).bekleyen, piyasaYollari(C, bekleyen).itkiler.length]).toEqual([1, 1])
    // S-P16-3: pay (KARARSIZ/bekleyen paydada değil) + toplam; kararlı itki yoksa pay null
    expect(piyasaPayi({ DOGRUDAN: 1, GERI_TEST: 1, DINLENME: 0, BASARISIZ: 2, KARARSIZ: 3, bekleyen: 1 })).toEqual({ pay: { DOGRUDAN: 0.25, GERI_TEST: 0.25, DINLENME: 0, BASARISIZ: 0.5 }, toplam: 8 })
    expect(piyasaPayi({ DOGRUDAN: 0, GERI_TEST: 0, DINLENME: 0, BASARISIZ: 0, KARARSIZ: 2, bekleyen: 1 })).toEqual({ pay: { DOGRUDAN: null, GERI_TEST: null, DINLENME: null, BASARISIZ: null }, toplam: 3 })
    // S-P16-3: karar mumu j — kararlı yolda j, bekleyen (yol yok) ve KARARSIZ'da null
    expect(piyasaYollari(C, tam).itkiler.map((e) => [e.yol, e.j])).toEqual([['DOGRUDAN', 1]])
    expect(piyasaYollari(C, [...sakin(), ITKI, ...sonra([102.5, 103.5])]).itkiler.map((e) => [e.yol, e.j])).toEqual([['GERI_TEST', 2]])
    expect(piyasaYollari(C, bekleyen).itkiler.map((e) => [e.yol, e.j])).toEqual([[null, null]])
    expect(piyasaYollari(C, [...sakin(), ITKI, ...sonra(Array(12).fill(103.1))]).itkiler.map((e) => [e.yol, e.j])).toEqual([['KARARSIZ', null]])
    const delikli = [...sakin(), ITKI, ...sonra([103.1, 103.1, 103.1]).filter((_, j) => j !== 1)]
    expect([piyasaYollari(C, delikli).bekleyen, piyasaYollari(C, delikli).itkiler.length]).toEqual([0, 0])
  })
})

const canli = (zamanMs = ITKI.closeTime + 5_000): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat: 103, zamanMs })
const ACILIS: ItkiAcilisi = { sembol: 'BTCUSDT', yon: 1, itkiMumMs: ITKI.openTime, ust: 103.2, alt: 99.9, kapanis: 103, ol: { aralikBirim: 2, hacimKati: 3, govdeYuzdesi: 90.9 } }
function gorunum(dv?: Partial<ItkiDurumu>): TurGorunumu<ItkiAcilisi, ItkiDurumu> {
  const a = itkiKalibi.ac(S, itkiKalibi.dogrula(S, ACILIS), canli())
  return { kalip: 'itki', durum: a.durum, sembol: a.sembol, aralik: a.aralik, karar: ACILIS, durumVerisi: { ...a.durumVerisi, ...dv }, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: false }
}
const hata = (f: () => unknown) => {
  try {
    f()
  } catch (e) {
    return e as { kod?: string; http?: number }
  }
  throw new Error('hata bekleniyordu')
}

describe('K · kalıp', () => {
  it('açılış: son karar anı = canlı örnek anı + 60 sn (K4); itki mumu kapanmadan açılmaz; bozuk açılış 400', () => {
    const t = gorunum()
    expect([t.durum, t.durumVerisi.sonKararMs, t.durumVerisi.secim]).toEqual(['BEKLIYOR', ITKI.closeTime + 5_000 + 60_000, null])
    expect(hata(() => itkiKalibi.ac(S, ACILIS, canli(ITKI.closeTime - 1_000)))).toMatchObject({ kod: 'INVALID_DECISION' })
    expect(hata(() => itkiKalibi.dogrula(S, { ...ACILIS, kapanis: 104 }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
  })
  it('seçim: dört yol; liste dışı 400; süre sonu / ikinci seçim WINDOW_CLOSED; dolum yok', () => {
    const t = gorunum()
    const a = itkiKalibi.kararVer!(S, t, { yol: 'GERI_TEST' }, null, ITKI.closeTime + 10_000)
    expect([a.durum, a.dolumlar, a.durumVerisi.secim]).toEqual(['ACIK', [], 'GERI_TEST'])
    for (const g of [{ yol: 'KARARSIZ' }, { yol: 'YOK' }, { secim: 'GIT' }]) expect(hata(() => itkiKalibi.kararVer!(S, t, g, null, ITKI.closeTime + 10_000))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(hata(() => itkiKalibi.kararVer!(S, t, { yol: 'DOGRUDAN' }, null, ITKI.closeTime + 5_000 + 60_000))).toMatchObject({ kod: 'WINDOW_CLOSED' })
    expect(hata(() => itkiKalibi.kararVer!(S, { ...t, durum: 'ACIK', durumVerisi: a.durumVerisi }, { yol: 'DOGRUDAN' }, null, ITKI.closeTime + 11_000))).toMatchObject({ kod: 'WINDOW_CLOSED' })
  })
  it('ilerlet ARTIMLI (mumlar ayrı tiklerde): gövdeye iniş hatırlanır → GERI_TEST; isabet; KAPANDI netP1x 0 (K5); sonuç şemayla', () => {
    const t0 = gorunum({ secim: 'GERI_TEST', secimMs: ITKI.closeTime + 10_000 })
    const k = sonra([102.5, 103.1, 103.5])
    const a1 = itkiKalibi.ilerlet(S, { ...t0, durum: 'ACIK' }, [k[0]!])
    expect([a1.durum, a1.durumVerisi.sonraki, a1.durumVerisi.govdeyeIndi]).toEqual(['ACIK', 1, true])
    const a2 = itkiKalibi.ilerlet(S, { ...t0, durum: 'ACIK', durumVerisi: a1.durumVerisi }, [k[0]!, k[1]!, k[2]!])
    const s = a2.sonuc as Record<string, unknown>
    expect([a2.durum, a2.netP1x, s.yol, s.secim, s.isabet, s.j, s.sayilir]).toEqual(['KAPANDI', 0, 'GERI_TEST', 'GERI_TEST', true, 3, true])
    expect(ItkiSonucSemasi.safeParse(s).success).toBe(true)
  })
  it('seçimsiz → YOK, puanlanır, KACIRILDI_GECERLI; KARARSIZ sayılır (KAPANDI, isabet null); delik → VOID nodata', () => {
    const y = itkiKalibi.ilerlet(S, gorunum(), sonra([103.5]))
    expect([y.durum, (y.sonuc as { secim: string }).secim, (y.sonuc as { sayilir: boolean }).sayilir, (y.sonuc as { yol: string }).yol, (y.sonuc as { j: number }).j]).toEqual(['KACIRILDI_GECERLI', 'YOK', false, 'DOGRUDAN', 1])
    const b = itkiKalibi.ilerlet(S, { ...gorunum({ secim: 'BASARISIZ' }), durum: 'ACIK' }, sonra([103.1, 99.5]))
    expect([b.durum, (b.sonuc as { yol: string }).yol, (b.sonuc as { isabet: boolean }).isabet, (b.sonuc as { j: number }).j]).toEqual(['KAPANDI', 'BASARISIZ', true, 2])
    const kk = itkiKalibi.ilerlet(S, { ...gorunum({ secim: 'DOGRUDAN' }), durum: 'ACIK' }, sonra(Array(12).fill(103.1)))
    expect([kk.durum, (kk.sonuc as { yol: string }).yol, (kk.sonuc as { isabet: unknown }).isabet, (kk.sonuc as { j: unknown }).j, kk.netP1x]).toEqual(['KAPANDI', 'KARARSIZ', null, 12, 0])
    const v = itkiKalibi.ilerlet(S, { ...gorunum({ secim: 'DOGRUDAN' }), durum: 'ACIK' }, [sonra([103.1, 103.1])[1]!])
    expect([v.durum, (v.sonuc as { void: string }).void]).toEqual(['VOID', 'nodata'])
  })
  it('kapı (E1): 4 sayılan kapanmış + 2 seçimsiz puanlanan → başka sembolde açılır; karar bekleyen çağrı / sembol meşgul / 6 sayılan → kapalı', () => {
    const dv = (secim: string | null, ek: Partial<ItkiDurumu> = {}) => ({ acildiMs: 0, sonKararMs: 10, secim, secimMs: 0, sonraki: 0, govdeyeIndi: false, ...ek }) as ItkiDurumu
    const kapanmis = Array.from({ length: 4 }, () => ({ sembol: 'BTCUSDT', durum: 'KAPANDI' as const, durumVerisi: dv('DOGRUDAN') }))
    const seçimsiz = Array.from({ length: 2 }, () => ({ sembol: 'ETHUSDT', durum: 'BEKLIYOR' as const, durumVerisi: dv('YOK') }))
    expect(itkiAcilabilirMi(S, [...kapanmis, ...seçimsiz], 'SOLUSDT', 100)).toBe(true)
    expect(itkiAcilabilirMi(S, [...kapanmis, ...seçimsiz], 'ETHUSDT', 100)).toBe(false) // sembol meşgul
    expect(itkiAcilabilirMi(S, [{ sembol: 'BTCUSDT', durum: 'BEKLIYOR', durumVerisi: dv(null, { sonKararMs: 200 }) }], 'SOLUSDT', 100)).toBe(false) // karar bekleyen
    expect(itkiAcilabilirMi(S, Array.from({ length: 6 }, () => ({ sembol: 'BTCUSDT', durum: 'KAPANDI' as const, durumVerisi: dv('BASARISIZ') })), 'SOLUSDT', 100)).toBe(false)
  })
  it('sefer tamam: 6 sayılan kart terminal → true (VOID yer dâhil); 5 → false', () => {
    const t = (n: number, durum = 'KAPANDI') => Array.from({ length: n }, (_, i) => ({ durum: durum as 'KAPANDI', durumVerisi: { secim: 'DOGRUDAN', turYeri: { turNo: 1, yer: i + 1 } } as unknown as ItkiDurumu }))
    expect([itkiKalibi.seferTamamMi!(t(6), S), itkiKalibi.seferTamamMi!(t(5), S)]).toEqual([true, false])
    expect(itkiKalibi.seferTamamMi!([...t(5), { durum: 'VOID', durumVerisi: { secim: 'GERI_TEST', turYeri: { turNo: 1, yer: 6 } } as unknown as ItkiDurumu }], S)).toBe(true)
  })
  it('karne: tembel ölçüt (eşitlikte sıra) · kazandı · seçim × isabet/ıska · KARARSIZ · VOID; şema + puan null; cümle anahtarları C-P16', () => {
    expect(tembelOlcut(['GERI_TEST', 'DOGRUDAN', 'KARARSIZ'])).toEqual({ yol: 'DOGRUDAN', isabet: 1 })
    const r = (secim: string, yol: string, sayilir = true) => ({ durum: 'KAPANDI' as const, sonuc: { yol, secim, sayilir, isabet: yol === 'KARARSIZ' || !sayilir ? null : secim === yol } })
    const turlar = [r('DOGRUDAN', 'BASARISIZ'), r('BASARISIZ', 'BASARISIZ'), r('GERI_TEST', 'GERI_TEST'), r('DOGRUDAN', 'KARARSIZ'), r('YOK', 'BASARISIZ', false), { durum: 'VOID' as const, sonuc: { void: 'offline' } }]
    const k = itkiKarnesi(turlar)
    expect([k.puanlanan, k.isabet, k.tembel, k.kararsiz, k.kazandi, k.void]).toEqual([3, 2, { yol: 'BASARISIZ', isabet: 2 }, 1, false, { n: 1 }])
    expect(k.sayilan).toBe(4) // S-P16-3: seçimli biten (YOK ve VOID dışarıda) — cümlenin n'i
    expect([k.secim.DOGRUDAN, k.secim.YOK]).toEqual([{ n: 2, isabet: 0, iska: 1 }, { n: 1, isabet: 0, iska: 0 }])
    const cumle = p16Cumleleri({ sayilan: 4, puanlanan: 3, isabet: 2, tembel: k.tembel, kararsiz: 1, secilen: '2/1/0/1', piyasa: '0/1/0/2' })
    expect(cumle.map((c) => c.anahtar)).toEqual(['puanlanan', 'isabet', 'tembel', 'kararsiz', 'dagilim'])
    expect(Object.keys(cumle[2]!.degerler)).toEqual(['path', 'lazy'])
    expect(ItkiKarnesiSemasi.safeParse({ ...k, cumle, puan: null }).success).toBe(true)
  })
  it('push: P16 başlığı katalogdan (Onay 231), gövde saniyeli son an', () => {
    expect(turOlayiPushMetni('itki', 'P16', 'LONG', 'BTCUSDT', new Date('2026-10-08T10:15:42Z')).en).toEqual({ baslik: 'Train · impulse call', govde: 'P16 · LONG BTCUSDT · until 10:15:42 UTC' })
  })
})

describe('E · kayıt eki', () => {
  beforeEach(() => p16BellekleriniSil())
  /** Sahte okuyucu: `veri(sym)` deliğe dayanıklı mumlar (null = okunamadı); okuma ve açık mum çağrıları sayılır. */
  const okuyucu = (veri: (s: string) => Mum[] | null, acik: ReturnType<typeof acikMumSatiri> = { openTime: 0, open: 100, high: 101, low: 99.5, close: 100.8, volume: 2 }) => {
    const o = {
      okuma: 0, acikIstek: [] as number[],
      mumlar: async (s: string) => (o.okuma += 1, veri(s)),
      acikMum: async (_s: string, _a: string, acilisMs: number) => (o.acikIstek.push(acilisMs), acik ? { ...acik, openTime: acilisMs } : null),
    }
    return o as P16Okuyuculari & { okuma: number; acikIstek: number[] }
  }

  it('kayıtta: sefer 0 · null (hedefTur yok, E1) · IV; kart itki {6, 3, 15m} (kartItkisi atmaz); sunucu açar; istemci tur açma 400; oyuncu gövdesi katı', async () => {
    const k = trainKalipKaydi().find((x) => x.id === 'itki')!
    expect(k.seferTanimi!(S, 'P16')).toEqual({ baslangicP1x: 0, hedefTur: null, aralik: '15m' })
    expect([kartItkisi(k, S), kartItkisi(k, {} as DersSabitleri)]).toEqual([{ sayi: 6, sembol: 3, aralik: '15m' }, null])
    expect(k.sunucuAcar!(S)).toBe(true)
    await expect(k.istemciTurAc!({ karar: {} } as never)).rejects.toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(k.istemciKarari!({ yol: 'DINLENME' })).toEqual({ yol: 'DINLENME' })
    expect(hata(() => k.istemciKarari!({ yol: 'DINLENME', fazla: 1 }))).toMatchObject({ http: 400 })
  })

  it('X209 · ara karne: sefer AÇIKKEN tembel oluşsa da kazandi null (kare 5 «—»); biten seferde dolu', () => {
    const ek = itkiEkiKur(okuyucu(() => null))
    const r = (secim: string, yol: string) => ({ durum: 'KAPANDI' as const, sonuc: { yol, secim, sayilir: true, isabet: secim === yol } })
    const turlar = [r('DOGRUDAN', 'BASARISIZ'), r('BASARISIZ', 'BASARISIZ'), r('GERI_TEST', 'BASARISIZ')]
    expect(itkiKarnesi(turlar).kazandi).toBe(false) // tembel oluştu (BASARISIZ · 3) → saf karne doldurur
    const acik = ek.karne!(S, { durum: 'ACIK', turlar, dersTurlari: turlar } as never)!
    expect(acik.kazandi).toBeNull()
    expect(acik).toMatchObject({ puanlanan: 3, isabet: 1, tembel: { yol: 'BASARISIZ', isabet: 3 } }) // öteki alanlar aynen (sayaçlar)
    expect(ItkiKarnesiSemasi.safeParse(acik).success).toBe(true)
    for (const durum of ['BITTI', 'IFLAS', 'SURESI_DOLDU'] as const) {
      expect(ek.karne!(S, { durum, turlar, dersTurlari: turlar } as never)!.kazandi).toBe(false)
    }
  })

  const simdi = T0 + 122 * IV + 30_000 // 121. mum kapanmış (DOGRUDAN), 122. oluşuyor
  const b = (turlar: unknown[] = []) => ({ dersId: 'P16', sabitler: S, sorgu: {}, simdiMs: simdi, tazeMs: 60_000, canli: async (s: string) => ({ sembol: s, fiyat: 103.6, zamanMs: simdi - 1_000 }), turlar })

  it('önizleme + nöbet: kapanış başına BİR okuma (sembol başına; ikinci yoklama okumaz); «bu mum» SON KAPANMIŞ mum + IV (K10); son itki; piyasa yolları; çağrı bayrağı', async () => {
    const o = okuyucu(() => [...sakin(), ITKI, ...sonra([103.5])])
    const ek = itkiEkiKur(o)
    const on = await ek.onizleme!(b() as never)
    expect(ItkiOnizlemeDtoSemasi.safeParse(on).success).toBe(true)
    expect(on).toMatchObject({ sonItki: { mumMs: ITKI.openTime, yon: 1, yol: 'DOGRUDAN', j: 1, cagri: false }, piyasaYollari: { DOGRUDAN: 3, bekleyen: 0 }, piyasaPayi: { DOGRUDAN: 1, GERI_TEST: 0, DINLENME: 0, BASARISIZ: 0 }, piyasaToplam: 3 })
    const nb = (await ek.bekleme!(b([{ kalip: 'itki', karar: { ...ACILIS, sembol: 'ETHUSDT' } }]) as never)).p16Izleme!
    await ek.bekleme!(b() as never)
    expect(P16IzlemeSemasi.safeParse(nb).success).toBe(true)
    expect(nb.map((x) => [x.sembol, x.sonItkiler[0]!.cagri])).toEqual([['BTCUSDT', false], ['ETHUSDT', true], ['SOLUSDT', false]])
    expect(nb[0]!.buMum!.hacimKati).toBeCloseTo(2 / ((18 + 3 + 1) / 20), 12) // ort. hacim son 20 kapanmış (itki mumu dâhil)
    expect(o.okuma).toBe(3) // önizleme + iki nöbet yoklaması: sembol başına tek okuma
    expect(new Set(o.acikIstek)).toEqual(new Set([T0 + 122 * IV])) // son kapanmış (121) + IV
  })

  it('Ş2 · üretim yolunda delikli 400 mumluk pencere: yollar sayılır, yalnız deliği içeren itki düşer; okunamayan (null) sonuç kapanış boyunca bellekte', async () => {
    // 120'deki itkinin puan penceresinde delik (122 yok); 250'deki itkinin ATR penceresi (150–249) deliksiz
    const ikinci = mum(250, 100, 103.2, 99.9, 103, 3)
    const dizi = [...sakin(), ITKI, ...sonra([103.1, 103.1, 103.1]).filter((_, j) => j !== 1), ...Array.from({ length: 126 }, (_, j) => mum(124 + j, 100, 100.5, 99.5, 100)), ikinci, mum(251, 103, 103.6, 102.9, 103.5)]
    const o = okuyucu(() => dizi)
    const on = await itkiEkiKur(o).onizleme!({ ...b(), simdiMs: T0 + 252 * IV + 30_000 } as never)
    expect((on as { piyasaYollari: Record<string, number> }).piyasaYollari).toMatchObject({ DOGRUDAN: 3, bekleyen: 0 }) // 120'deki itki (delikli) düştü, 250'deki sayıldı ×3 sembol
    expect((on as { sonItki: { mumMs: number } }).sonItki.mumMs).toBe(ikinci.openTime)
    const bos = okuyucu(() => null)
    const ek = itkiEkiKur(bos)
    expect(await ek.onizleme!(b() as never)).toMatchObject({ sonItki: null, buMum: null, piyasaYollari: null })
    await ek.bekleme!(b() as never)
    expect([bos.okuma, (await ek.bekleme!(b() as never)).p16Izleme]).toEqual([3, null])
  })

  it('N4 · nöbet sembol başına düşer: ETH okunamazsa BTC ve SOL satırları gelir', async () => {
    const o = okuyucu((s) => (s === 'ETHUSDT' ? null : [...sakin(), ITKI, ...sonra([103.5])]))
    const nb = (await itkiEkiKur(o).bekleme!(b() as never)).p16Izleme!
    expect(nb.map((x) => x.sembol)).toEqual(['BTCUSDT', 'SOLUSDT'])
  })

  it('«bu mum»: dönen satırın açılışı istenen değilse null (K10); okuyucu null → buMum null, önizleme düşmez', async () => {
    expect(acikMumSatiri([T0, '1', '2', '0.5', '1.5', '10'], T0 + IV)).toBeNull()
    expect(acikMumSatiri([T0, '1', '2', '0.5', '1.5', '10'], T0)).toEqual({ openTime: T0, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 })
    const on = await itkiEkiKur(okuyucu(() => [...sakin(), ITKI], null)).onizleme!(b() as never)
    expect((on as { buMum: unknown }).buMum).toBeNull()
  })

  it('Ş2 · spot ağırlık bütçesi: sayaç + 2 > tavan ya da 429 beklemesi → istek yok (null); başlık sayacı düzeltir; 429 → Retry-After beklemesi', async () => {
    const depo = new Map<string, string>()
    let saat = T0
    const istek: string[] = []
    const art = async (k: string, n: number) => { const v = Number(depo.get(k) ?? 0) + n; depo.set(k, String(v)); return v }
    const redis = { get: async (k: string) => depo.get(k) ?? null, set: async (k: string, v: string) => (depo.set(k, v), 'OK'), incrBy: art, decrBy: (k: string, n: number) => art(k, -n), pExpire: async () => true }
    const ortam = (durum = 200, baslik: Record<string, string> = {}) => ({ redis: redis as never, saat: () => saat, getir: async (u: string) => (istek.push(u), { status: durum, headers: baslik, data: durum === 200 ? [[T0, '1', '2', '0.5', '1.5', '10', T0 + IV - 1]] : [] }) })
    expect(await varsayilanP16Okuyuculari(ortam(200, { 'x-mbx-used-weight-1m': '41' })).mumlar('BTCUSDT', '15m', T0, 1)).toHaveLength(1)
    expect(depo.get(spotAgirlikAnahtari(saat))).toBe('41')
    depo.set(spotAgirlikAnahtari(saat), String(P16_SPOT_TAVANI - 1))
    expect(await varsayilanP16Okuyuculari(ortam()).mumlar('BTCUSDT', '15m', T0, 1)).toBeNull()
    expect(istek).toHaveLength(1)
    saat += 60_000
    expect(await varsayilanP16Okuyuculari(ortam(429, { 'retry-after': '30' })).mumlar('BTCUSDT', '15m', T0, 1)).toBeNull()
    expect(Number(depo.get(SPOT_BEKLE_ANAHTARI))).toBe(saat + 30_000)
    expect(await varsayilanP16Okuyuculari(ortam()).mumlar('BTCUSDT', '15m', T0, 1)).toBeNull()
    expect(istek).toHaveLength(2)
  })

  it('görünür durum katı; kayıt bekleniyor yalnız sıradaki puan mumu gecikince', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'itki')!
    const t = { ...gorunum({ secim: 'DOGRUDAN', sonraki: 0 }), durum: 'ACIK' as const }
    const g0 = k.gorunurDurum!(S, t as never, canli(ITKI.closeTime + IV))
    const g1 = k.gorunurDurum!(S, t as never, canli(ITKI.closeTime + IV + 60_000))
    expect([ItkiGorunurDurumSemasi.safeParse(g0).success, (g0 as { kayitBekleniyor: boolean }).kayitBekleniyor, (g1 as { kayitBekleniyor: boolean }).kayitBekleniyor]).toEqual([true, false, true])
  })
})
