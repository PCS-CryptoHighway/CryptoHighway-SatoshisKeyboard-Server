/**
 * TRAIN · P16 vektör bağı (P16-PLAN-2026-11-06 §3 kabul S-P16-2 a) — C-P16 vektörü (`vektorler/p16.json`: pilotun kendi
 * hesap fonksiyonları, gerçek Binance spot 15m kaydı) ↔ Server P16 motoru (`kalip/itki.ts` + karne kancası + cümle).
 *
 *  A — sabitler: vektörün sabitleri = ders içeriği `p16.json` (motor ders sabitleriyle koşar).
 *  O — ölçü: 26 vaka × `itkiOlc` (ATR · ort. hacim · aralık/ATR · hacim katı · gövde · yön) + `itkiMi`; ATR 500 kolu.
 *  S — dört yol: `itkiSinifi` yol · j · okunan mum (delikte null).
 *  P — piyasa: üç sembolün 400 mumluk penceresi × `piyasaYollari` (sayım + itki listesi, delik düşer, bekleyen).
 *  G — aynı kapanış: üç sembol aynı mumda itki → kapı yalnız ilkini açar (SYMS sırası).
 *  K — karne + cümle: 12 tembel dizisi; yollar piyasa mumlarından YENİDEN sınıflanır, karne kancası + cümle değerleri pilotla.
 */
import fs from 'fs'
import path from 'path'
import type { Mum } from '../../src/features/market/klines.service'
import type { DersSabitleri, TrainTurDurumu } from '../../src/features/sk-train/kalip.arayuz'
import {
  itkiAcilabilirMi,
  itkiMi,
  itkiOlc,
  itkiSabitleri,
  itkiSinifi,
  piyasaPayi,
  piyasaYollari,
  type ItkiDurumu,
  type ItkiSonucYolu,
  type ItkiYonu,
} from '../../src/features/sk-train/kalip/itki'
import { itkiEkiKur } from '../../src/features/sk-train/kalip.kayit'
import type { P16Okuyuculari } from '../../src/features/sk-train/p16.okuma'
import type { ItkiKarnesi } from '../../src/features/sk-train/train.schema'

const KOK = path.join(__dirname, '../..')
const oku = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(KOK, p), 'utf-8')) as T

type HamMum = [number, number, number, number, number, number]
interface Olcu { atr: number; vma: number; rngX: number; volX: number; body: number; dir: number }
interface Vaka {
  id: string; sym: string; grup: string | null; itkiMumMs: number; mumIndeksi: number; etiketler: string[]; mumlar: HamMum[]
  sonuc: { olcu: Olcu | null; itki: boolean; yol: ItkiSonucYolu | null; j: number | null; okunanMum: number | null; atr500: number | null; rngX500: number | null; itki500: boolean | null }
}
interface PiyasaItkisi { mumMs: number; yon: ItkiYonu; yol: ItkiSonucYolu | null; j: number | null; okunanMum: number }
interface Tembel {
  dizi: string; secimler: string; secim: string[]; itkiler: Array<{ sym: string; mumMs: number; yol: ItkiSonucYolu }>
  beklenen: { puanlanan: number; isabet: number; kararsiz: number; tembel: { yol: string; isabet: number; puanlanan: number } | null; kazandi: boolean }
  pilotCumle: { en: string[]; tr: string[] }
}
interface Vektor {
  kalip: string; ders: string; sabitler: Record<string, unknown>; mumBicimi: string[]; acilanAyniKapanis: string
  kapsam: Record<string, boolean>; olculemedi: string[]; vakalar: Vaka[]
  piyasa: Record<string, { mumSayisi: number; ilkMumMs: number; sonMumMs: number; itkiler: PiyasaItkisi[]; sayim: Record<string, number>; mumlar: HamMum[] }>
  tembel: Tembel[]
}

const V = oku<Vektor>('tests/sk/train/vektorler/p16.json')
const DERS = oku<{ id: string; kalip: string; sabitler: Record<string, { deger: unknown; kaynakIzi: string }> }>('src/content/sk/train/dersler/p16.json')
const S = DERS.sabitler as unknown as DersSabitleri
const C = itkiSabitleri(S)
const EN = oku<Record<string, string>>('src/content/sk/i18n/en/train.json')
const TR = oku<Record<string, string>>('src/content/sk/i18n/tr/train.json')

const mum = ([openTime, open, high, low, close, volume]: HamMum): Mum => ({ openTime, open, high, low, close, volume, closeTime: openTime + C.ivMs - 1 })
/** Göreli 1e-9 (pilot ile Server aynı formül; yalnız kayan nokta sırası farkına pay). */
const yakin = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b))

describe('A · vektör ↔ ders içeriği', () => {
  it('kalıp · ders · sabitler birebir; mum biçimi Binance kline sırası; kapsam açıkları yalnız «ölçülemedi» listesindekiler', () => {
    expect([V.kalip, V.ders, DERS.kalip, DERS.id]).toEqual(['itki', 'P16', 'itki', 'P16'])
    expect(Object.fromEntries(Object.entries(DERS.sabitler).map(([k, v]) => [k, v.deger]))).toEqual(V.sabitler)
    expect(V.mumBicimi).toEqual(['openTime', 'open', 'high', 'low', 'close', 'volume'])
    expect(Object.entries(V.kapsam).filter(([, v]) => !v).map(([k]) => k).sort()).toEqual([...V.olculemedi].sort())
    expect([V.vakalar.length, Object.keys(V.piyasa), V.tembel.length]).toEqual([26, ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], 12])
  })
})

describe('O · S · vakalar (gerçek kayıt) × itkiOlc · itkiMi · itkiSinifi', () => {
  it.each(V.vakalar.map((v) => [v.id, v] as const))('%s', (_id, v) => {
    const mumlar = v.mumlar.map(mum)
    expect(mumlar[v.mumIndeksi]!.openTime).toBe(v.itkiMumMs)
    const o = itkiOlc(C, mumlar, v.mumIndeksi)
    const b = v.sonuc.olcu
    if (b === null) expect(o).toBeNull()
    else {
      expect(o).not.toBeNull()
      const fark = ([['atr', o!.atr, b.atr], ['vma', o!.ortHacim, b.vma], ['rngX', o!.aralikBirim, b.rngX], ['volX', o!.hacimKati, b.volX], ['body', o!.govde, b.body]] as const)
        .filter(([, s, p]) => !yakin(s, p))
      expect(fark).toEqual([])
      expect(o!.yon).toBe(b.dir)
    }
    expect(itkiMi(C, o)).toBe(v.sonuc.itki)
    if (v.sonuc.atr500 !== null) {
      const o5 = itkiOlc({ ...C, atrLook: 500 }, mumlar, v.mumIndeksi)
      expect([yakin(o5!.atr, v.sonuc.atr500), yakin(o5!.aralikBirim, v.sonuc.rngX500!), itkiMi(C, o5)]).toEqual([true, true, v.sonuc.itki500])
    }
    if (!v.sonuc.itki) return
    const m = mumlar[v.mumIndeksi]!
    const s = itkiSinifi(C, mumlar, { itkiMumMs: m.openTime, yon: o!.yon as ItkiYonu, ust: m.high, alt: m.low, kapanis: m.close })
    expect([s.yol, s.j, s.sonraki]).toEqual([v.sonuc.yol, v.sonuc.j, v.sonuc.okunanMum])
  })

  it('kapsam: on yol hücresi (yukarı/aşağı × dört yol + KARARSIZ) · delik · ATR 100↔500 farkı vakalarda gerçekten var', () => {
    const yol = (yon: number, y: string) => V.vakalar.some((v) => v.sonuc.itki && v.sonuc.olcu?.dir === yon && v.sonuc.yol === y)
    for (const y of ['DOGRUDAN', 'GERI_TEST', 'DINLENME', 'BASARISIZ', 'KARARSIZ']) expect([y, yol(1, y), yol(-1, y)]).toEqual([y, true, true])
    expect(V.vakalar.some((v) => v.sonuc.olcu === null)).toBe(true)
    expect(V.vakalar.some((v) => v.sonuc.itki && v.sonuc.yol === null)).toBe(true)
    expect(V.vakalar.some((v) => v.sonuc.itki500 !== null && v.sonuc.itki500 !== v.sonuc.itki)).toBe(true)
  })
})

describe('P · piyasa yolları (400 mumluk gerçek pencere)', () => {
  it.each(Object.keys(V.piyasa))('%s: sayım + itki listesi (yön · yol) pilot recalc ile birebir', (sym) => {
    const p = V.piyasa[sym]!
    const mumlar = p.mumlar.map(mum)
    expect([mumlar.length, mumlar[0]!.openTime, mumlar[mumlar.length - 1]!.openTime]).toEqual([p.mumSayisi, p.ilkMumMs, p.sonMumMs])
    const r = piyasaYollari(C, mumlar)
    const { itkiler, ...sayim } = r
    expect(sayim).toEqual(p.sayim)
    // S-P16-3: pay 0–1 oran (pilot defter :770–771 yüzdesi ÷ 100, payda = kararlı dört yol) + toplam (pilot hist.length)
    const { pay, toplam } = piyasaPayi(r)
    const karar = p.sayim.DOGRUDAN! + p.sayim.GERI_TEST! + p.sayim.DINLENME! + p.sayim.BASARISIZ!
    expect(pay).toEqual({ DOGRUDAN: (p.sayim.DOGRUDAN! / karar), GERI_TEST: (p.sayim.GERI_TEST! / karar), DINLENME: (p.sayim.DINLENME! / karar), BASARISIZ: (p.sayim.BASARISIZ! / karar) })
    expect(toplam).toBe(p.itkiler.length)
    expect(itkiler.map((e) => [e.itkiMumMs, e.yon, e.yol])).toEqual(p.itkiler.map((e) => [e.mumMs, e.yon, e.yol]))
    // S-P16-3: karar mumu j = pilotun j'si (kararlı yolda); yol yok / KARARSIZ → null (pilot «—»)
    expect(itkiler.map((e) => e.j)).toEqual(p.itkiler.map((e) => (e.yol === null || e.yol === 'KARARSIZ' ? null : e.j)))
  })
})

describe('G · aynı kapanışta birden çok sembol', () => {
  it('grup vakaları aynı mumda itki; ilk sembol açılınca karar penceresinde ötekiler kapalı → açılan = vektörün `acilanAyniKapanis`ı', () => {
    const g = V.vakalar.filter((v) => v.grup === 'ayni-kapanis')
    expect(g.map((v) => v.sym)).toEqual(C.semboller)
    expect(new Set(g.map((v) => v.itkiMumMs)).size).toBe(1)
    expect(g.every((v) => v.sonuc.itki)).toBe(true)
    const simdi = g[0]!.itkiMumMs + C.ivMs + 1000
    const turlar: Array<{ sembol: string; durum: TrainTurDurumu; durumVerisi: ItkiDurumu }> = []
    const acilan: string[] = []
    for (const v of g) {
      if (!itkiAcilabilirMi(S, turlar, v.sym, simdi)) continue
      acilan.push(v.sym)
      turlar.push({ sembol: v.sym, durum: 'BEKLIYOR', durumVerisi: { acildiMs: simdi, sonKararMs: simdi + C.kararMs, secim: null, secimMs: null, sonraki: 0, govdeyeIndi: false } as unknown as ItkiDurumu })
    }
    expect(acilan).toEqual([V.acilanAyniKapanis])
  })
})

describe('K · karne + cümle (12 tembel dizisi)', () => {
  const piyasaMumlari = Object.fromEntries(Object.entries(V.piyasa).map(([sym, p]) => [sym, p.mumlar.map(mum)]))
  /** Dizinin yolu vektörün etiketinden DEĞİL, piyasa mumlarından motorla yeniden sınıflanır. */
  const yeniden = (sym: string, mumMs: number): ItkiSonucYolu | null => {
    const mumlar = piyasaMumlari[sym]!
    const i = mumlar.findIndex((m) => m.openTime === mumMs)
    const o = itkiOlc(C, mumlar, i)
    if (!itkiMi(C, o)) return null
    const m = mumlar[i]!
    return itkiSinifi(C, mumlar, { itkiMumMs: m.openTime, yon: o.yon, ust: m.high, alt: m.low, kapanis: m.close }).yol
  }
  const karne = itkiEkiKur({} as P16Okuyuculari).karne!
  const deger = (k: ItkiKarnesi, anahtar: string, ad: string) => k.cumle!.find((c) => c.anahtar === anahtar)?.degerler[ad]?.deger

  it.each(V.tembel.map((t) => [`${t.dizi} · ${t.secimler}`, t] as const))('%s', (_ad, t) => {
    expect(t.itkiler.map((e) => [e.sym, e.mumMs, yeniden(e.sym, e.mumMs)])).toEqual(t.itkiler.map((e) => [e.sym, e.mumMs, e.yol]))
    const turlar = t.itkiler.map((e, i) => {
      const secim = t.secim[i]!
      return { durum: 'KAPANDI' as TrainTurDurumu, sonuc: { yol: e.yol, secim, sayilir: secim !== 'YOK', isabet: e.yol === 'KARARSIZ' ? null : secim === e.yol } as Record<string, unknown> }
    })
    const k = karne(S, { durum: 'BITTI', turlar } as never) as ItkiKarnesi
    const b = t.beklenen
    expect(k.sayilan).toBe(t.secim.filter((s) => s !== 'YOK').length) // S-P16-3: cümlenin n'i sunucudan
    expect(deger(k, 'puanlanan', 'n')).toBe(k.sayilan)
    expect([k.puanlanan, k.isabet, k.kararsiz, k.tembel, k.kazandi]).toEqual([b.puanlanan, b.isabet, b.kararsiz, b.tembel && { yol: b.tembel.yol, isabet: b.tembel.isabet }, b.kazandi])
    // Cümle değerleri pilotun kendi cümlesiyle (EN + TR): sayılar, tembel yolun kısa adı, A/B/C/D dağılımı.
    const en = /^(\d+) of your (\d+) impulses were scored; you called (\d+) right\.(?: Picking (.+) every time would have hit (\d+)\.)?(?: (\d+) undecided\.)?$/.exec(t.pilotCumle.en[0]!)
    const tr = /^(\d+) itkinin (\d+) tanesi puanlandı; (\d+) tanesini bildin\.(?: Her seferinde (.+) seçmek (\d+) tutturdu\.)?(?: (\d+) kararsız\.)?$/.exec(t.pilotCumle.tr[0]!)
    const dEn = /^You picked A\/B\/C\/D ([\d/]+); the market did ([\d/]+)\.$/.exec(t.pilotCumle.en[1]!)
    const dTr = /^A\/B\/C\/D seçimin ([\d/]+); piyasa ([\d/]+) yaptı\.$/.exec(t.pilotCumle.tr[1]!)
    expect([en, tr, dEn, dTr].every(Boolean)).toBe(true)
    expect([deger(k, 'puanlanan', 'scored'), deger(k, 'puanlanan', 'n'), deger(k, 'isabet', 'hits')]).toEqual([Number(en![1]), Number(en![2]), Number(en![3])])
    expect([Number(tr![2]), Number(tr![1]), Number(tr![3])]).toEqual([Number(en![1]), Number(en![2]), Number(en![3])])
    // X63: `path` = `etiket` (train: i18n anahtarı, istemci t() ile çizer); anahtar iki katalogda pilotun kısa adı.
    const yolAnahtari = deger(k, 'tembel', 'path') as string | undefined
    expect(yolAnahtari === undefined || /^train:p16\.yolKisa\.[A-Z_]+$/.test(yolAnahtari)).toBe(true)
    const yol = yolAnahtari?.slice('train:p16.yolKisa.'.length)
    expect([EN[`p16.yolKisa.${yol}`], TR[`p16.yolKisa.${yol}`], deger(k, 'tembel', 'lazy')]).toEqual([en![4], tr![4], Number(en![5])])
    expect(deger(k, 'kararsiz', 'undecided')).toBe(en![6] === undefined ? undefined : Number(en![6]))
    expect([deger(k, 'dagilim', 'picked'), deger(k, 'dagilim', 'market')]).toEqual([dEn![1], dEn![2]])
    expect([dTr![1], dTr![2]]).toEqual([dEn![1], dEn![2]])
  })
})
