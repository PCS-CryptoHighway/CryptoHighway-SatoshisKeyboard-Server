/**
 * TRAIN · S-P07 — likidite (P07) oyuncuya görünen üç parça · 2026-11-01
 * P07-PLAN §3 S-P07 kabul (a)–(d) · §4 S1 · S3 · S5 · S7.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  G — görünür durum (a): gösterim sırası, kilitten önce/sonra alanlar, grup sırası sızmaz (anahtar sırası dahil).
 *  O — tahmin önizlemesi (b): pariteler gösterim sırasında, defter depth-SECIM_LIMIT (YENILEME_TUR_MS'den eski
 *      değil), merdiven pilot `mini()` kuralı, ölçek sunucudan; alınamayan defter/hacim null + neden; tahmin
 *      aşaması dışında 409; sorgu yok.
 *  C — cümle (c): pilotun DOM'dan okunan cümlesi (vektör `beklenen.cumle`) ile değer jetonları bit bit; 14 şablonun
 *      hepsi bir dala bağlı; sınır işaretleri; karne cümlesi son kapanan turdan, tur sürerken null.
 *  K — kanıt tablosu (d): pilotun 2026-09-24 19:00:20 tablosu.
 *  Z — dolum zili (S7) · H — hacim24.ts (Binance taklidi + gerçek Redis) · S — önizleme sınırı (S1).
 */
jest.mock('axios', () => {
  const get = jest.fn()
  return { __esModule: true, default: { get }, get }
})

import fs from 'fs'
import path from 'path'

import axios from 'axios'

import redisClient from '../../src/core/config/redis'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { BINANCE_AJANI, BINANCE_SOKET_OMRU_MS } from '../../src/features/sk-train/binance.ajani'
import { hamDefterCevir } from '../../src/features/sk-train/derinlik'
import { HACIM24_KAYNAKLARI, hacim24Al, hacim24HizDurumunuSifirla, hacim24OnbellekAnahtari, hacim24SpotRedisiniAyarla, hamHacimCevir } from '../../src/features/sk-train/hacim24'
import { sahteSpotRedis } from '../utils/sahte-spot-redis'
import { BellekTurMotoru, TrainHatasi, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import {
  LIKIDITE_MERDIVEN_OLCEGI,
  likiditeGorunurDurum,
  likiditeKarneCumlesi,
  likiditeMerdiveni,
  likiditeOlayZilleri,
  likiditeOnizlemesi,
} from '../../src/features/sk-train/kalip.kayit'
import {
  type DerinlikSonucu,
  type LikiditeBagimliliklari,
  type LikiditeDurumu,
  type LikiditeTurSonucu,
  defterYuru,
  likiditeKalibi,
  likiditeKilitle,
  likiditeSabitleri,
  likiditeSeferAyari,
  likiditeTurAc,
} from '../../src/features/sk-train/kalip/likidite'
import { CUMLE_DEGER_TURLERI, type CumleDegeri, type CumleSatiri, likiditeCumleleri, sablonTutuculari } from '../../src/features/sk-train/sonuc.cumlesi'
import { CumleSatiriSemasi, LikiditeGorunurDurumSemasi, LikiditeOnizlemeDtoSemasi } from '../../src/features/sk-train/train.schema'
import { ONIZLEME_DAKIKA_SINIRI, ONIZLEME_PAYI, ONIZLEME_URUN_SINIRI, onizlemeDakikaSiniri } from '../../src/features/sk-train/train.route'
import type { OnizlemeBaglami, SeferTurOzeti } from '../../src/features/sk-train/tur.service'

// ─── Vektör (sk-train-kalip-p07 ile aynı dosya: gerçek Binance defterleri + pilotun kendi ekranı) ──────────

type HamDefter = { lastUpdateId: number; bids: [string, string][]; asks: [string, string][] }
interface HamYanit { sembol: string; limit: number; durum: number; alindiMs: number; govde: HamDefter }
interface Anlik { id: string; kilitMs: number; pilotSecimi: string[]; secim: HamYanit[]; dolum: HamYanit[] }
interface TurVektoru { anlik: string; ad: string; tahmin: Record<string, number>; beklenen: { puan: number; cumle: string } }
interface Vektor { sabitler: Record<string, { deger: number | string; kaynakIzi: string }>; anliklar: Anlik[]; turlar: TurVektoru[] }

const KOK = path.join(__dirname, '../..')
const V: Vektor = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p07.json'), 'utf8'))
const DERS = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p07.json'), 'utf8'))
/** Ürün sabitleri (ders JSON'u; vektörün 13 sabiti + önizleme/hacim ritmi). */
const SABITLER: DersSabitleri = Object.fromEntries(Object.entries(DERS.sabitler as Record<string, { deger: number | string; kaynakIzi: string }>).map(([ad, s]) => [ad, { deger: s.deger, kaynakIzi: s.kaynakIzi }]))
const S = likiditeSabitleri(SABITLER)
const anlik = (id: string) => V.anliklar.find((a) => a.id === id)!

function yanittanSonuc(y: HamYanit): DerinlikSonucu {
  if (y.durum >= 400 && y.durum < 500) return { durum: 'SEMBOL_YOK', http: y.durum }
  const ham = hamDefterCevir(y.govde)
  if (!ham) throw new Error(`vektör defteri bozuk: ${y.sembol}`)
  return { durum: 'VAR', defter: { sembol: y.sembol, limit: y.limit, alindiMs: y.alindiMs, kaynak: 'data-api.binance.vision', ...ham } }
}

class Saat {
  constructor(public ms: number) {}
  readonly oku = () => this.ms
}

function kayitliDerinlik(a: Anlik, saat: Saat): LikiditeBagimliliklari['derinlik'] {
  return async (sembol, limit) => {
    const y = (limit === S.dolumLimit ? a.dolum : a.secim).find((x) => x.sembol === sembol)
    if (!y) throw new Error(`kayıtta yok: ${sembol}:${limit}`)
    saat.ms = Math.max(saat.ms, y.alindiMs)
    return yanittanSonuc(y)
  }
}

/** rastgele 0.5 → karıştırma grup sırasını bozar (BTC, QUICK, ATOM): sızıntı testi anlamlı. */
function turKur(a: Anlik) {
  const saat = new Saat(a.secim[0]!.alindiMs - 1000)
  const motor = new BellekTurMotoru({ saat: saat.oku, tazeMs: TAZE_MS, kaliplar: [likiditeKalibi] })
  const sefer = motor.seferAc({ userId: 'u1', dersId: 'P07', icerikSurumu: 1, sabitler: SABITLER, ...likiditeSeferAyari(SABITLER) })
  const dep: LikiditeBagimliliklari = { derinlik: kayitliDerinlik(a, saat), saat: saat.oku, uyu: async (ms) => void (saat.ms += ms), rastgele: () => 0.5 }
  return { saat, motor, sefer, dep }
}

async function kapanmisTur(t: TurVektoru) {
  const a = anlik(t.anlik)
  const { saat, motor, sefer, dep } = turKur(a)
  const acik = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: `g:${t.ad}` }, dep)
  saat.ms = a.kilitMs
  const tur = await likiditeKilitle(motor, { turId: acik.id, govde: { tahminler: t.tahmin } }, dep)
  expect(tur.durum).toBe('KAPANDI')
  return { tur, sonuc: tur.sonuc as unknown as LikiditeTurSonucu }
}

// ═══ G — görünür durum (a) ═══════════════════════════════════════════════════

describe('G · gorunurDurum (a)', () => {
  it('kilitten önce: gösterim sırası, tahmin/kilit/dolum anı null, merdiven = MERDIVEN; şema strict; grup sırası yok', async () => {
    const a = anlik('A1')
    const { motor, sefer, dep } = turKur(a)
    const acik = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: 'g1' }, dep)
    const dv = acik.durumVerisi as LikiditeDurumu
    expect(dv.semboller).toEqual(a.pilotSecimi) // iç durumda grup sırası (derin → sığ)
    expect(dv.sira).not.toEqual(dv.semboller) // bu tohumla karışık
    const g = likiditeGorunurDurum(SABITLER, dv)
    expect(g).toEqual({ asama: 'tahmin', sira: dv.sira, tahminler: null, kilitMs: null, dolumEnErkenMs: null, merdiven: S.merdiven })
    expect(Object.keys(g)).not.toContain('semboller')
    expect(JSON.stringify(g)).not.toContain(dv.semboller.join('","')) // grup sırası metinde de yok
    expect(acik.sembol).toBe(dv.sira.join(',')) // tur satırı da gösterim sırasıyla
    expect(LikiditeGorunurDurumSemasi.safeParse({ ...g, semboller: dv.semboller }).success).toBe(false)
  })

  it('kilitten sonra: tahminler GÖSTERİM sırasıyla (anahtar sırası), kilitMs, dolumEnErkenMs = kilit + KILIT_SN; bitti aşaması', async () => {
    const t = V.turlar.find((x) => x.anlik === 'A1')!
    const a = anlik('A1')
    const { saat, motor, sefer } = turKur(a)
    const dep0: LikiditeBagimliliklari = { derinlik: kayitliDerinlik(a, saat), saat: saat.oku, uyu: async () => undefined, rastgele: () => 0.5 }
    const acik = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: 'g2' }, dep0)
    saat.ms = a.kilitMs
    // grup sırasıyla gönderilen tahminler
    const kilit = motor.kararVer(acik.id, { asama: 'kilit', tahminler: Object.fromEntries(a.pilotSecimi.map((s) => [s, t.tahmin[s]!])) }, null)
    const dv = kilit.durumVerisi as LikiditeDurumu
    const g = likiditeGorunurDurum(SABITLER, dv)
    expect(g.asama).toBe('dolum-bekliyor')
    expect(Object.keys(g.tahminler!)).toEqual(dv.sira)
    expect(Object.keys(dv.tahminler!)).toEqual(a.pilotSecimi) // iç durumda grup sırasıyla — DTO'ya öyle gitmez
    expect([g.kilitMs, g.dolumEnErkenMs]).toEqual([a.kilitMs, a.kilitMs + 3000])
    expect(LikiditeGorunurDurumSemasi.parse(g)).toEqual(g)
    const { tur } = await kapanmisTur(t)
    expect(likiditeGorunurDurum(SABITLER, tur.durumVerisi as LikiditeDurumu).asama).toBe('bitti')
  })
})

// ═══ O — tahmin önizlemesi (b) ═══════════════════════════════════════════════

function baglam(a: Anlik, dv: LikiditeDurumu, ek: Partial<OnizlemeBaglami> = {}, cagri: Array<[string, number, number | undefined]> = []): OnizlemeBaglami {
  const simdi = a.kilitMs - 1000
  return {
    dersId: 'P07', sabitler: SABITLER, sorgu: {}, simdiMs: simdi,
    kapanmisMumlar: async () => null, canli: async () => null,
    acikTur: async () => ({ durum: 'BEKLIYOR', durumVerisi: dv }),
    derinlik: async (sembol, limit, sc) => {
      cagri.push([sembol, limit, sc.enErkenMs])
      return yanittanSonuc(a.secim.find((y) => y.sembol === sembol)!)
    },
    hacim24: async (sembol, omurMs) => ({ durum: 'VAR', hacim: { sembol, hacimUsd: 1_000_000 + omurMs, degisimYuzde: -3.036, alindiMs: simdi - 5 } }),
    ...ek,
  }
}
const DV = (a: Anlik): LikiditeDurumu => ({ asama: 'tahmin', semboller: a.pilotSecimi, sira: [a.pilotSecimi[2]!, a.pilotSecimi[0]!, a.pilotSecimi[1]!] })

describe('O · tahmin önizlemesi (b)', () => {
  it('pariteler gösterim sırasında; depth-SECIM_LIMIT, YENILEME_TUR_MS\'den eski defter yok; orta · makas · kademe sayısı defterden; hacim önbelleği HACIM_YENILEME_MS', async () => {
    const a = anlik('A1')
    const cagri: Array<[string, number, number | undefined]> = []
    const o = await likiditeOnizlemesi(baglam(a, DV(a), {}, cagri))
    expect(LikiditeOnizlemeDtoSemasi.parse(o)).toEqual(o)
    expect(o.pariteler.map((p) => p.sembol)).toEqual(DV(a).sira)
    expect(cagri.map(([s, l, e]) => [s, l, e])).toEqual(DV(a).sira.map((s) => [s, 100, a.kilitMs - 1000 - 3000]))
    for (const p of o.pariteler) {
      const ham = hamDefterCevir(a.secim.find((y) => y.sembol === p.sembol)!.govde)!
      const w = defterYuru(ham, S.tutar, S.fee)!
      expect(p.defter).toMatchObject({ orta: w.mid, enIyiAlis: ham.bids[0]![0], enIyiSatis: ham.asks[0]![0], makasYuzde: w.spread, alisKademe: ham.bids.length, satisKademe: ham.asks.length })
      expect([p.defterYok, p.hacim?.hacimUsd]).toEqual([null, 1_000_000 + 60_000])
    }
    expect([o.kalip, o.tutar, o.yenilemeMs]).toEqual(['likidite', 10000, 3000])
  })

  it('merdiven = pilot `mini()`: mesafe % ve kümülatif $ kademe dahil; çizgi sol alttan, her kademede yatay sonra dikey, ölçeğe yerleşik', async () => {
    const a = anlik('A1')
    const o = await likiditeOnizlemesi(baglam(a, DV(a)))
    for (const p of o.pariteler) {
      const ham = hamDefterCevir(a.secim.find((y) => y.sembol === p.sembol)!.govde)!
      // pilotun döngüsü birebir (P07:335-336), bağımsız yazım
      const mid = (ham.bids[0]![0] + ham.asks[0]![0]) / 2
      let cum = 0
      const beklenen: Array<[number, number]> = []
      for (const [fp, q] of ham.bids) {
        const d = (1 - fp / mid) * 100
        if (d > 10) break
        cum += fp * q
        beklenen.push([d, cum])
        if (cum > 20000) break
      }
      expect(p.defter!.kademeler.map((k) => [k.mesafeYuzde, k.kumulatifUsd])).toEqual(beklenen)
      const c = p.defter!.cizgi
      expect(c[0]).toEqual({ x: 0, y: 0 })
      expect(c).toHaveLength(1 + 2 * beklenen.length)
      for (let i = 0; i < beklenen.length; i++) {
        const lx = (Math.log10(Math.max(beklenen[i]![0], 1e-3)) + 3) / 4
        expect(c[1 + 2 * i]!.x).toBeCloseTo(lx, 12)
        expect(c[2 + 2 * i]!.x).toBe(c[1 + 2 * i]!.x)
        expect(c[2 + 2 * i]!.y).toBeCloseTo(Math.min(beklenen[i]![1], 20000) / 20000, 12)
        expect(c[1 + 2 * i]!.y).toBe(i === 0 ? 0 : c[2 * i]!.y)
      }
    }
  })

  it('merdiven kesimi (sentetik defter): uç %10 dahil, ötesi yok; y tavanını geçen kademe yazılır, sonrası yazılmaz', () => {
    const k = likiditeMerdiveni({ bids: [[100, 10], [90, 1], [89.9, 1]], asks: [[100, 1]] })
    // 100 → %0 · 90 → %10 (dahil; kayan noktada 9,999…) · 89.9 → %10,1 (dur)
    expect(k.kademeler).toHaveLength(2)
    expect(k.kademeler[1]!.mesafeYuzde).toBeCloseTo(10, 12)
    expect(k.cizgi[k.cizgi.length - 1]!.x).toBeCloseTo(1, 12)
    const t = likiditeMerdiveni({ bids: [[100, 150], [99, 100], [98, 100]], asks: [[100, 1]] })
    expect(t.kademeler.map((x) => x.kumulatifUsd)).toEqual([15000, 24900]) // 2. kademe tavanı (20.000) geçti → 3. yok
    expect(t.cizgi[t.cizgi.length - 1]!.y).toBe(1)
  })

  it('ölçek: log x 0,001–10 %, y 0–20.000 $; TUTAR çizgisi 0,5; basamak ve etiket x\'leri sunucudan (istemci log hesabı yapmaz)', async () => {
    const a = anlik('A1')
    const { olcek } = await likiditeOnizlemesi(baglam(a, DV(a)))
    expect(olcek).toMatchObject({ xMinYuzde: 0.001, xMaxYuzde: 10, yMaxUsd: 20000, tutarY: 0.5 })
    expect(olcek.etiketler).toEqual([{ yuzde: 0.01, x: 0.25 }, { yuzde: 0.1, x: 0.5 }, { yuzde: 1, x: 0.75 }])
    expect(olcek.basamaklar.map((b) => b.yuzde)).toEqual(S.merdiven)
    expect([olcek.basamaklar[0]!.x, olcek.basamaklar[olcek.basamaklar.length - 1]!.x]).toEqual([0, 1])
    expect(LIKIDITE_MERDIVEN_OLCEGI.etiketler).toEqual([0.01, 0.1, 1])
  })

  it('defter alınamazsa o parite null + neden (OFFLINE · SEMBOL_YOK · BOS); hacim alınamazsa null; ötekiler dolu', async () => {
    const a = anlik('A1')
    const [s0, s1, s2] = DV(a).sira as [string, string, string]
    const o = await likiditeOnizlemesi(
      baglam(a, DV(a), {
        derinlik: async (sembol) =>
          sembol === s0 ? { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' } : sembol === s1 ? { durum: 'SEMBOL_YOK', http: 400 } : { durum: 'VAR', defter: { ...(yanittanSonuc(a.secim.find((y) => y.sembol === s2)!) as Extract<DerinlikSonucu, { durum: 'VAR' }>).defter, asks: [] } },
        hacim24: async (sembol) => (sembol === s1 ? { durum: 'OFFLINE', sebep: 'BAG' } : { durum: 'VAR', hacim: { sembol, hacimUsd: 5, degisimYuzde: 1, alindiMs: 1 } }),
      }),
    )
    expect(o.pariteler.map((p) => [p.sembol, p.defter, p.defterYok, p.hacim === null])).toEqual([
      [s0, null, 'OFFLINE', false],
      [s1, null, 'SEMBOL_YOK', true],
      [s2, null, 'BOS', false],
    ])
  })

  it('N2: biçimi bozuk defter (çapraz · sıfır adet) → o parite null + BOZUK (500 değil)', async () => {
    const a = anlik('A1')
    const [s0, s1] = DV(a).sira as [string, string, string]
    const var_ = (sembol: string) => (yanittanSonuc(a.secim.find((y) => y.sembol === sembol)!) as Extract<DerinlikSonucu, { durum: 'VAR' }>).defter
    const o = await likiditeOnizlemesi(
      baglam(a, DV(a), {
        derinlik: async (sembol) => {
          const d = var_(sembol)
          if (sembol === s0) return { durum: 'VAR', defter: { ...d, asks: [[d.bids[0]![0] / 2, 1]] } } // çapraz
          if (sembol === s1) return { durum: 'VAR', defter: { ...d, bids: [[d.bids[0]![0], 0], ...d.bids.slice(1)] } } // sıfır adet
          return { durum: 'VAR', defter: d }
        },
      }),
    )
    expect(o.pariteler.map((p) => p.defterYok)).toEqual(['BOZUK', 'BOZUK', null])
  })

  it('yalnız tahmin bekleyen açık turda: tur yok · kilitli · bitti → 409 WINDOW_CLOSED; sorgu verilirse 400', async () => {
    const a = anlik('A1')
    const red = async (b: OnizlemeBaglami) => likiditeOnizlemesi(b).then(() => null, (e: TrainHatasi) => [e.kod, e.http])
    expect(await red(baglam(a, DV(a), { acikTur: async () => null }))).toEqual(['WINDOW_CLOSED', 409])
    expect(await red(baglam(a, { ...DV(a), asama: 'dolum-bekliyor', tahminler: {}, kilitMs: 1 }, { acikTur: async () => ({ durum: 'ACIK', durumVerisi: { ...DV(a), asama: 'dolum-bekliyor' } }) }))).toEqual(['WINDOW_CLOSED', 409])
    expect(await red(baglam(a, DV(a), { acikTur: async () => ({ durum: 'KAPANDI', durumVerisi: { ...DV(a), asama: 'bitti' } }) }))).toEqual(['WINDOW_CLOSED', 409])
    // kilitten önce VOID'lenmiş tur: iç durum hâlâ `tahmin` — tur durumu da denetlenir
    expect(await red(baglam(a, DV(a), { acikTur: async () => ({ durum: 'VOID', durumVerisi: DV(a) }) }))).toEqual(['WINDOW_CLOSED', 409])
    expect(await red({ ...baglam(a, DV(a)), sorgu: { sembol: 'BTCUSDT' } })).toEqual(['INVALID_DECISION', 400])
  })
})

// ═══ C — cümle (c) ═══════════════════════════════════════════════════════════

/** Pilotun ekran biçimi (`_canli.js`: yüzde U+2212 eksi, `kx` ×, `usd` $1,234.56). */
function bicim(v: CumleDegeri): string {
  const n = v.deger as number
  const on = v.sinir ?? ''
  if (v.tur === 'metin') return String(v.deger)
  if (v.tur === 'yuzde') return `${on}${n.toFixed(v.ondalik)}%`
  if (v.tur === 'yuzdeIsaretli') return `${on}${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(v.ondalik)}%`
  if (v.tur === 'carpan') return `${on}${n.toFixed(v.ondalik)}×`
  if (v.tur === 'tutar') return `$${(n / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  throw new Error(`beklenmeyen tür ${v.tur}`)
}
const EN: Record<string, string> = DERS.metin.en.sonucCumleleri
const TR: Record<string, string> = DERS.metin.tr.sonucCumleleri
const ciz = (satirlar: CumleSatiri[], sablon: Record<string, string>) =>
  satirlar.map((s) => sablon[s.anahtar]!.replace(/\{\{(\w+)\}\}/g, (_m, ad: string) => bicim(s.degerler[ad]!))).join(' ')
/** Değer jetonları (sembol · yüzde · kat · $), şablon «2x» = pilot «2×». */
const jetonlar = (m: string) => m.replace(/(\d)x\b/g, '$1×').match(/[A-Z0-9]+USDT|[<≥>]?[−-]?\d[\d.,]*%|>?\d[\d.]*×|\$[\d,]+\.\d{2}/g) ?? []

describe('C · p07 cümlesi (c)', () => {
  it.each(V.turlar.map((t) => [`${t.anlik} ${t.ad}`, t] as const))('%s: pilotun cümlesiyle değer jetonları bit bit; dal; tutucular şablonla birebir', async (_ad, t) => {
    const { sonuc } = await kapanmisTur(t)
    const satirlar = likiditeCumleleri(sonuc, S.kaymaTaban)
    expect(jetonlar(ciz(satirlar, EN))).toEqual(jetonlar(t.beklenen.cumle))
    const dal = /^All three within/.test(t.beklenen.cumle) ? 'ikiKatIcinde' : /The book gave only/.test(t.beklenen.cumle) ? 'kaymaAz' : 'kaymaFazla'
    expect(satirlar[0]!.anahtar).toBe(dal)
    for (const s of satirlar) {
      expect([s.anahtar, Object.keys(s.degerler).sort()]).toEqual([s.anahtar, sablonTutuculari(EN[s.anahtar]!)])
      expect([s.anahtar, sablonTutuculari(TR[s.anahtar]!)]).toEqual([s.anahtar, sablonTutuculari(EN[s.anahtar]!)])
      for (const d of Object.values(s.degerler)) expect(CUMLE_DEGER_TURLERI).toContain(d.tur)
    }
    // para sayıları tur satırının defter cent'i (kare 3 ile aynı): çıkış = kalın paritenin toplamP1x
    const kalin = sonuc.semboller.find((x) => x.sym === sonuc.cumle.kalin)!
    expect(satirlar.find((s) => s.anahtar === 'ucret')!.degerler.cikis!.deger).toBe(kalin.toplamP1x)
    expect(satirlar.find((s) => s.anahtar === 'ucret-2')!.degerler.ucret!.deger).toBe(kalin.ucretP1x)
  })

  /** Sentetik girdi (vektör değil): dal kapsamı ve sınır işaretleri. */
  const girdi = (cumle: Partial<Parameters<typeof likiditeCumleleri>[0]['cumle']>, sem: Partial<Parameters<typeof likiditeCumleleri>[0]['semboller'][number]>[] = []) => ({
    semboller: ['AUSDT', 'BUSDT', 'CUSDT'].map((sym, i) => ({ sym, g: 0.1, slip: 0.05, out: false, toplamP1x: 1000 + i, ucretP1x: 999, ...sem[i] })),
    cumle: { anahtar: 'ikiKatIcinde' as const, ince: 'AUSDT', kalin: 'BUSDT', kotu: 'CUSDT', oran: 2.5, kalinKipirdamadi: false, kat: 1.5, katAltSinir: false, kalinAyri: true, ...cumle },
  })

  it('14 şablonun hepsi bir dala bağlı (üç dal × kalın kıpırdadı/kıpırdamadı); fazlada kötü = kalın → kalın satırı yok', () => {
    const anahtarlar = new Set<string>()
    for (const anahtar of ['ikiKatIcinde', 'kaymaFazla', 'kaymaAz'] as const) {
      for (const kalinKipirdamadi of [false, true]) likiditeCumleleri(girdi({ anahtar, kalinKipirdamadi }), 0.001).forEach((s) => anahtarlar.add(s.anahtar))
    }
    expect([...anahtarlar].sort()).toEqual(Object.keys(EN).sort())
    expect(Object.keys(EN)).toHaveLength(14)
    const ayniParite = likiditeCumleleri(girdi({ anahtar: 'kaymaFazla', kotu: 'BUSDT', kalinAyri: false }), 0.001).map((s) => s.anahtar)
    expect(ayniParite).toEqual(['kaymaFazla', 'kaymaFazla-2', 'kaymaFazla-3', 'kaymaFazla-4', 'ucret', 'ucret-2'])
  })

  it('sınır işaretleri: defter bitti «≥» (kalın satırında yok) · tabanın altı «<0.001%» · kat/oran alt sınır «>»; basamak pilotun', () => {
    const s = likiditeCumleleri(girdi({ anahtar: 'kaymaFazla', katAltSinir: true, kat: 12.4 }, [{}, { out: true, slip: 0.2 }, { out: true, slip: 0.0123, g: 0.005 }]), 0.001)
    for (const x of s) expect(CumleSatiriSemasi.parse(x)).toEqual(x) // ortak DTO: `sinir` + `carpan` şemada
    const v = (a: string, ad: string) => s.find((x) => x.anahtar === a)!.degerler[ad]!
    // çıkış = kalın paritenin toplamı, ücret = kalının ücreti, toplam = kötü paritenin toplamı (girdi: toplam 1000+i, ücret 999)
    expect([v('ucret', 'cikis').deger, v('ucret-2', 'ucret').deger, v('kaymaFazla-3', 'toplam').deger]).toEqual([1001, 999, 1002])
    expect(v('kaymaFazla-2', 'kayma')).toEqual({ tur: 'yuzdeIsaretli', deger: -0.0123, ondalik: 3, sinir: '≥' })
    expect(v('kaymaFazla-2', 'kat')).toEqual({ tur: 'carpan', deger: 12.4, ondalik: 0, sinir: '>' })
    expect(v('kaymaFazla', 'tahmin')).toEqual({ tur: 'yuzdeIsaretli', deger: -0.005, ondalik: 3 })
    expect(v('kalinKayma', 'kalinKayma')).toEqual({ tur: 'yuzdeIsaretli', deger: -0.2, ondalik: 2 }) // pilot `kay(kalin.slip)`: ≥ yok
    const t = likiditeCumleleri(girdi({ kalinKipirdamadi: true, oran: 3.25 }, [{ slip: 0.0005 }]), 0.001)
    expect(t.find((x) => x.anahtar === 'ikiKatIcinde-2')!.degerler.kayma).toEqual({ tur: 'yuzde', deger: 0.001, ondalik: 3, sinir: '<' })
    expect(t.find((x) => x.anahtar === 'ikiKatIcinde-3')!.degerler.oran).toEqual({ tur: 'carpan', deger: 3.25, ondalik: 1, sinir: '>' })
    expect(bicim({ tur: 'yuzdeIsaretli', deger: -0.05, ondalik: 2 })).toBe('−0.05%')
  })

  it('karne cümlesi: son KAPANDI turun cümlesi (VOID atlanır); tur sürerken ya da hiç kapanan yokken null', async () => {
    const [t1, t2] = [V.turlar[0]!, V.turlar[2]!]
    const s1 = (await kapanmisTur(t1)).sonuc
    const s2 = (await kapanmisTur(t2)).sonuc
    const ozet = (durum: SeferTurOzeti['durum'], sonuc: LikiditeTurSonucu | null): SeferTurOzeti => ({ durum, oyuncuKarari: true, netP1x: sonuc ? -1 : null, sonuc: sonuc as unknown as Record<string, unknown> })
    expect(likiditeKarneCumlesi(SABITLER, [ozet('KAPANDI', s1), ozet('KAPANDI', s2), ozet('VOID', null)])).toEqual(likiditeCumleleri(s2, S.kaymaTaban))
    expect(likiditeKarneCumlesi(SABITLER, [ozet('KAPANDI', s1), ozet('BEKLIYOR', null)])).toBeNull()
    expect(likiditeKarneCumlesi(SABITLER, [ozet('KAPANDI', s1), ozet('ACIK', null)])).toBeNull()
    expect(likiditeKarneCumlesi(SABITLER, [ozet('VOID', null)])).toBeNull()
  })
})

// ═══ Z — dolum zili (S7) ═════════════════════════════════════════════════════

describe('Z · dolum zili (§4 S7)', () => {
  it('dolum-bekliyor → bitti (puanlı) tek kayıt; anı dolum anı; VOID (puansız) ve aynı aşama zil yok', async () => {
    const t = V.turlar[0]!
    const { tur } = await kapanmisTur(t)
    const son = tur.durumVerisi as LikiditeDurumu
    expect(son.dolum).toEqual({ ms: (tur.sonuc as unknown as LikiditeTurSonucu).dolumMs, puan: t.beklenen.puan, puanTavani: 300 })
    const { dolum: _d, ...once0 } = son
    const once: LikiditeDurumu = { ...once0, asama: 'dolum-bekliyor' }
    const z = likiditeOlayZilleri(once, son)
    expect(z).toEqual([
      {
        olay: 'dolum', anMs: (tur.sonuc as unknown as LikiditeTurSonucu).dolumMs,
        cumle: { anahtar: 'train:likidite.olay.dolum', degerler: { p1: { tur: 'sayi', deger: t.beklenen.puan, ondalik: 0 }, p2: { tur: 'sayi', deger: 300, ondalik: 0 } } },
        veri: { puan: String(t.beklenen.puan), puanTavani: '300' },
      },
    ])
    expect(likiditeOlayZilleri(once, { ...once, asama: 'bitti' })).toEqual([]) // VOID ya da eski satır: bitti ama dolum yok
    expect(likiditeOlayZilleri(once, { ...son, asama: 'dolum-bekliyor' })).toEqual([]) // aşama bitti değil
    expect(likiditeOlayZilleri(son, son)).toEqual([])
    expect(likiditeOlayZilleri(null, son)).toEqual([])
  })
})

// ═══ K — pilot kanıt tablosu (d) ═══════════════════════════════════════════════

describe('K · pilot kanıt tablosu (2026-09-24 19:00:20, depth-500, 10.000 VIRTUAL $)', () => {
  /** Tablonun beş sütunu 4 hanede: brüt · kayma $ · ücret · net · toplam (pilot `ucret3` + sayfa = elle). */
  const TABLO = {
    BTCUSDT: { orta: 84418.005, kademe: 1, brut: 9999.9994, kayma: 0.0006, ucret: 10.0, net: 9989.9994, toplam: 10.0006 },
    ATOMUSDT: { orta: 1.7855, kademe: 4, brut: 9985.0582, kayma: 14.9418, ucret: 9.9851, net: 9975.0732, toplam: 24.9268 },
    QUICKUSDT: { orta: 0.00934, kademe: 2, brut: 9978.6389, kayma: 21.3611, ucret: 9.9786, net: 9968.6602, toplam: 31.3398 },
  }
  const h4 = (v: number) => Math.round(v * 1e4) / 1e4

  it('BTC (tek kademe, girdi defteri tablodan tek çözüm: alış 84.418,00 · satış 84.418,01) → beş sayı tabloyla aynı', () => {
    const w = defterYuru({ bids: [[84418.0, 1]], asks: [[84418.01, 1]] }, S.tutar, S.fee)!
    const b = TABLO.BTCUSDT
    expect([w.mid, w.lv, w.out]).toEqual([b.orta, b.kademe, false])
    expect([h4(w.got), h4(w.cost), h4(w.fee), h4(w.net), h4(w.tot)]).toEqual([b.brut, b.kayma, b.ucret, b.net, b.toplam])
  })

  it('üç satırın iç tutarlılığı (sayfa = elle): brüt × FEE = ücret · brüt − ücret = net · kayma + ücret = toplam = TUTAR − net — 4 hanelik yazımın son basamağı içinde', () => {
    // Tablo sayıları 4 haneye yuvarlanmış yazımdır (girdi defteri saklanmadı): yuvarlanmış iki sayının farkı/toplamı
    // son basamakta ±1 oynar (ATOM 9.985,0582 − 9,9851 = 9.975,0731 ↔ tablo 9.975,0732) → tolerans 1e-4.
    const yakin = (sym: string, a: number, b: number) => expect([sym, Math.abs(a - b) <= 1e-4 + 1e-9]).toEqual([sym, true])
    for (const [sym, r] of Object.entries(TABLO)) {
      yakin(sym, r.brut * S.fee, r.ucret)
      yakin(sym, r.brut - r.ucret, r.net)
      yakin(sym, r.kayma + r.ucret, r.toplam)
      yakin(sym, S.tutar - r.net, r.toplam)
      yakin(sym, r.brut + r.kayma, S.tutar) // defter yetti: dolan kısmın ortadaki değeri = 10.000
    }
  })
})

// ═══ S — önizleme sınırı (§4 S1) ═════════════════════════════════════════════

describe('S · önizleme sınırı ders sabitinden (§4 S1)', () => {
  it('⌈60 000 ÷ YENILEME_TUR_MS⌉ + pay; taban 20 korunur; kalıp tavanı (S-P08 kaydırıcı 240) + pay; ürün içeriğiyle 250', () => {
    expect(onizlemeDakikaSiniri([{ sabitler: { YENILEME_TUR_MS: { deger: 3000 } } }])).toBe(20 + ONIZLEME_PAYI)
    expect(onizlemeDakikaSiniri([{ sabitler: { YENILEME_TUR_MS: { deger: 7000 } } }])).toBe(ONIZLEME_DAKIKA_SINIRI)
    expect(onizlemeDakikaSiniri([{ sabitler: {} }])).toBe(ONIZLEME_DAKIKA_SINIRI)
    expect(onizlemeDakikaSiniri([{ kalip: 'x', sabitler: {} }], () => 240)).toBe(240 + ONIZLEME_PAYI)
    expect(onizlemeDakikaSiniri([{ kalip: 'x', sabitler: { YENILEME_TUR_MS: { deger: 3000 } } }], () => undefined)).toBe(20 + ONIZLEME_PAYI)
    // P07 30/dk · P08 kaldıraç kaydırıcısı 4/sn (S-P08 §4 S4) → en sık ritim kazanır
    expect(ONIZLEME_URUN_SINIRI).toBe(Math.max(Math.ceil(60_000 / (SABITLER.YENILEME_TUR_MS!.deger as number)), 4 * 60) + ONIZLEME_PAYI)
  })
})

// ═══ H — hacim24.ts (Binance taklidi + gerçek Redis) ══════════════════════════

const get = axios.get as jest.Mock
const cevap = (status: number, data: unknown, headers: Record<string, string> = {}) => ({ status, data, headers })
const T24 = { symbol: 'ATOMUSDT', priceChange: '-0.046', priceChangePercent: '-3.036', quoteVolume: '1801439.65670000', lastPrice: '1.469' }

describe('H · hacim24.ts (ticker/24hr)', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect()
  })
  beforeEach(async () => {
    get.mockReset()
    hacim24HizDurumunuSifirla()
    hacim24SpotRedisiniAyarla(sahteSpotRedis().r) // X52: ortak spot kapısı test başına bellek içi
    await redisClient.del(hacim24OnbellekAnahtari('ATOMUSDT'))
  })
  afterAll(async () => {
    hacim24SpotRedisiniAyarla()
    await redisClient.del(hacim24OnbellekAnahtari('ATOMUSDT'))
    await redisClient.quit()
  })

  it('B3 · ortak ajan açık bağlantı tutar (keepAlive, boş soket 60 sn; Node varsayılanı 5 sn)', () => {
    const a = BINANCE_AJANI as unknown as { keepAlive: boolean; options: { timeout?: number; keepAlive?: boolean } }
    expect([a.keepAlive, a.options.keepAlive, a.options.timeout]).toEqual([true, true, BINANCE_SOKET_OMRU_MS])
    expect(BINANCE_SOKET_OMRU_MS).toBeGreaterThanOrEqual(60_000)
  })

  it('ayrıştırma: quoteVolume + priceChangePercent; sembol eşleşmez ya da sayı değilse null', () => {
    expect(hamHacimCevir(T24, 'ATOMUSDT')).toEqual({ hacimUsd: 1801439.6567, degisimYuzde: -3.036 })
    expect(hamHacimCevir(T24, 'BTCUSDT')).toBeNull()
    expect(hamHacimCevir({ ...T24, quoteVolume: 'x' }, 'ATOMUSDT')).toBeNull()
    expect(hamHacimCevir({ ...T24, quoteVolume: 1 }, 'ATOMUSDT')).toBeNull()
  })

  it('VAR + önbellek (ömür = çağıranın ders sabiti); ikinci çağrı Binance\'e gitmez', async () => {
    get.mockResolvedValueOnce(cevap(200, T24, { 'x-mbx-used-weight-1m': '6' }))
    const r = await hacim24Al('ATOMUSDT', 60_000, { saat: () => 1_000 })
    expect(r).toEqual({ durum: 'VAR', hacim: { sembol: 'ATOMUSDT', hacimUsd: 1801439.6567, degisimYuzde: -3.036, alindiMs: 1_000 } })
    expect(get.mock.calls[0]![0]).toBe(HACIM24_KAYNAKLARI[0])
    expect(get.mock.calls[0]![1].httpsAgent).toBe(BINANCE_AJANI) // S-P07 B3: derinlikle aynı açık bağlantı
    expect(await hacim24Al('ATOMUSDT', 60_000)).toEqual(r)
    expect(get).toHaveBeenCalledTimes(1)
    const ttl = await redisClient.pTTL(hacim24OnbellekAnahtari('ATOMUSDT'))
    expect(ttl).toBeGreaterThan(55_000)
    expect(ttl).toBeLessThanOrEqual(60_000)
  })

  it('5xx → yedek kaynak; ikisi de düşerse OFFLINE BAG; 400 SEMBOL_YOK; bozuk gövde OFFLINE BOZUK (önbelleğe yazılmaz)', async () => {
    get.mockResolvedValueOnce(cevap(503, {})).mockResolvedValueOnce(cevap(200, T24))
    expect((await hacim24Al('ATOMUSDT', 60_000)).durum).toBe('VAR')
    expect(get.mock.calls[1]![0]).toBe(HACIM24_KAYNAKLARI[1])
    await redisClient.del(hacim24OnbellekAnahtari('ATOMUSDT'))
    get.mockReset().mockResolvedValue(cevap(503, {}))
    expect(await hacim24Al('ATOMUSDT', 60_000)).toEqual({ durum: 'OFFLINE', sebep: 'BAG' })
    get.mockReset().mockResolvedValue(cevap(400, { code: -1121 }))
    expect(await hacim24Al('ATOMUSDT', 60_000)).toEqual({ durum: 'SEMBOL_YOK', http: 400 })
    get.mockReset().mockResolvedValue(cevap(200, { symbol: 'ATOMUSDT' }))
    expect(await hacim24Al('ATOMUSDT', 60_000)).toEqual({ durum: 'OFFLINE', sebep: 'BOZUK' })
    expect(await redisClient.get(hacim24OnbellekAnahtari('ATOMUSDT'))).toBeNull()
  })

  it('429 → Retry-After boyunca istek yok (OFFLINE HIZ_SINIRI); ağırlık tavanı dolmuşsa istek atılmaz', async () => {
    get.mockResolvedValue(cevap(429, {}, { 'retry-after': '30' }))
    expect(await hacim24Al('ATOMUSDT', 60_000, { saat: () => 120_000 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    const n = get.mock.calls.length
    expect(await hacim24Al('ATOMUSDT', 60_000, { saat: () => 140_000 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(get.mock.calls.length).toBe(n)
    hacim24HizDurumunuSifirla()
    get.mockReset().mockResolvedValueOnce(cevap(503, {}, { 'x-mbx-used-weight-1m': '5999' }))
    await hacim24Al('ATOMUSDT', 60_000, { saat: () => 180_000 })
    expect(get).toHaveBeenCalledTimes(1) // 5999 + 2 > 6000 → yedeğe de gidilmez
  })
})
