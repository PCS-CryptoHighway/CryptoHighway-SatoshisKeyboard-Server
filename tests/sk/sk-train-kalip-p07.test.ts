/**
 * TRAIN · KALIP `likidite` (P07) + `derinlik.ts` — TS-2f (2026-10-02)
 * TRAIN-MIMARI-NOTU §3.6 · §7 · §8.1 TS-2f; DERSLER KARAR 3 · 10 · 33.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  V — VEKTÖR: `tests/sk/train/vektorler/p07.json` = pilot sayfasının KENDİ
 *      hesabı (başsız Chrome), GERÇEK Binance defterleri (iki an). Dolum
 *      yürüyüşü + başa baş kayan noktada birebir; tur puanı, sıra, sonuç
 *      cümlesinin dalı ve sayıları pilotun ekranıyla aynı; tur uç
 *      işleyicisinden bellek içi motora karşı uçtan uca koşar.
 *  K — KURAL: sınır ve hata yolları. Buradaki defterler SENTETİK girdidir
 *      (vektör değil; adı "sentetik" diye geçer) — gerçek veride elde
 *      edilemeyen durumlar: aday yok, ince defter, boş defter, eski defter.
 *  D — DERİNLİK: Binance taklidi (axios) + GERÇEK Redis (kalıcılıksız,
 *      `REDIS_URL`): ayrıştırma, yedek kaynak, 4xx, 429/418 Retry-After,
 *      ağırlık tavanı, önbellek ömrü ve `enErkenMs`.
 */
jest.mock('axios', () => {
  const get = jest.fn()
  return { __esModule: true, default: { get }, get }
})

import fs from 'fs'
import path from 'path'

import axios from 'axios'

import { sahteSpotRedis } from '../utils/sahte-spot-redis'
import redisClient from '../../src/core/config/redis'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { dolardanP1x } from '../../src/features/sk-cekirdek/para.rules'
import {
  AGIRLIK_TAVANI_DK,
  DERINLIK_KAYNAKLARI,
  DERINLIK_ONBELLEK_MS,
  derinlikAl,
  derinlikHizDurumunuSifirla,
  derinlikSpotRedisiniAyarla,
  derinlikOnbellekAnahtari,
  hamDefterCevir,
} from '../../src/features/sk-train/derinlik'
import { BINANCE_AJANI } from '../../src/features/sk-train/binance.ajani'
import { BellekTurMotoru, TrainHatasi, bitenDeneyimMi, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import {
  type DerinlikSonucu,
  type LikiditeBagimliliklari,
  type LikiditeTurSonucu,
  basaBas,
  defterBiciminiDenetle,
  defterYuru,
  likiditeKalibi,
  likiditeKilitle,
  likiditeSabitleri,
  likiditeSeferAyari,
  likiditeAcisKarari,
  likiditeTurAc,
  pariteSec,
} from '../../src/features/sk-train/kalip/likidite'
import { KAYNAK_IZI_DESENI } from '../../src/features/sk-train/train.schema'

// ─── Vektör dosyası ─────────────────────────────────────────────────────────

type HamDefter = { lastUpdateId: number; bids: [string, string][]; asks: [string, string][] }
interface HamYanit { sembol: string; limit: number; durum: number; alindiMs: number; govde: HamDefter }
interface Anlik { id: string; kilitMs: number; pilotSecimi: string[]; pilotSutunlari: string[]; secim: HamYanit[]; dolum: HamYanit[] }
interface TurVektoru {
  anlik: string
  ad: string
  sinir: string
  tahmin: Record<string, number>
  beklenen: { puanlar: Record<string, number>; puan: number; sira: boolean; ucretToplami: string; cumle: string; ekran: Record<string, Record<string, string>> }
}
interface YuruVektoru { anlik: string; sembol: string; usd: number; beklenen: { yuru: unknown; basabas: unknown } }
interface Vektor { sabitler: Record<string, { deger: number | string; kaynakIzi: string; pilot: string }>; anliklar: Anlik[]; turlar: TurVektoru[]; yuruyusler: YuruVektoru[] }

const V: Vektor = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p07.json'), 'utf8'))
const SABITLER: DersSabitleri = Object.fromEntries(Object.entries(V.sabitler).map(([ad, s]) => [ad, { deger: s.deger, kaynakIzi: s.kaynakIzi }]))
const S = likiditeSabitleri(SABITLER)
const anlik = (id: string) => V.anliklar.find((a) => a.id === id)!

/** Ham yanıt → derinlik sonucu (derinlik.ts'in ayrıştırmasıyla). */
function yanittanSonuc(y: HamYanit): DerinlikSonucu {
  if (y.durum >= 400 && y.durum < 500) return { durum: 'SEMBOL_YOK', http: y.durum }
  const ham = hamDefterCevir(y.govde)
  if (!ham) throw new Error(`vektör defteri bozuk: ${y.sembol}`)
  return { durum: 'VAR', defter: { sembol: y.sembol, limit: y.limit, alindiMs: y.alindiMs, kaynak: 'data-api.binance.vision', ...ham } }
}

// ─── Test saati + bağımlılıklar ─────────────────────────────────────────────

class Saat {
  constructor(public ms: number) {}
  readonly oku = () => this.ms
}

interface Kayit { sembol: string; limit: number; enErkenMs?: number; ms: number }

/** Kayıttaki gerçek yanıtları veren derinlik; cevap anında saat cevabın alınma anına ilerler (ağ gecikmesi). */
function kayitliDerinlik(a: Anlik, saat: Saat, kayit: Kayit[] = []): LikiditeBagimliliklari['derinlik'] {
  return async (sembol, limit, secenek) => {
    kayit.push({ sembol, limit, enErkenMs: secenek.enErkenMs, ms: saat.ms })
    const y = (limit === S.dolumLimit ? a.dolum : a.secim).find((x) => x.sembol === sembol)
    if (!y) throw new Error(`kayıtta yok: ${sembol}:${limit}`)
    saat.ms = Math.max(saat.ms, y.alindiMs)
    return yanittanSonuc(y)
  }
}

function bagimliliklar(saat: Saat, derinlik: LikiditeBagimliliklari['derinlik'], uykular: number[] = []): LikiditeBagimliliklari {
  return {
    derinlik,
    saat: saat.oku,
    uyu: async (ms) => {
      uykular.push(ms)
      saat.ms += ms
    },
    rastgele: () => 0.5,
  }
}

function motorKur(saat: Saat) {
  const motor = new BellekTurMotoru({ saat: saat.oku, tazeMs: TAZE_MS, kaliplar: [likiditeKalibi] })
  const sefer = motor.seferAc({ userId: 'u1', dersId: 'P07', icerikSurumu: 1, sabitler: SABITLER, ...likiditeSeferAyari(SABITLER) })
  return { motor, sefer }
}

/** Pilot biçimi (`_canli.js` fmt/usd) — yalnız ekrandaki metinle karşılaştırmak için. */
const usdMetni = (n: number) => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const katMetni = (k: number) => (k >= 10 ? String(Math.round(k)) : k.toFixed(1))

// ═══ V — VEKTÖRLER ══════════════════════════════════════════════════════════

describe('V · P07 vektörleri (pilotun kendi hesabı, gerçek Binance defteri)', () => {
  test('V0 · vektör dosyası: ≥ 5 tur, iki gerçek defter anı, sınır durumları; her sabit kaynak izi kodlu ve kayıtta', () => {
    expect(V.turlar.length).toBeGreaterThanOrEqual(5)
    expect(V.anliklar.length).toBeGreaterThanOrEqual(2)
    for (const a of V.anliklar) {
      expect(a.dolum.map((d) => d.limit)).toEqual(a.dolum.map(() => 500))
      for (const d of a.dolum) expect(d.alindiMs).toBeGreaterThanOrEqual(a.kilitMs + 3000) // pilot: dolum 3 sn sonraki defterden
    }
    // sınırlar gerçekten temsil ediliyor (vektör böyle değilse test kendini kandırır)
    const dallar = new Set(V.turlar.map((t) => (/^All three within/.test(t.beklenen.cumle) ? 'iki' : /The book gave only/.test(t.beklenen.cumle) ? 'az' : 'fazla')))
    expect([...dallar].sort()).toEqual(['az', 'fazla', 'iki'])
    expect(V.turlar.some((t) => t.beklenen.sira)).toBe(true)
    expect(V.turlar.some((t) => !t.beklenen.sira)).toBe(true)
    expect(V.turlar.some((t) => Object.values(t.beklenen.puanlar).includes(0))).toBe(true)
    expect(V.yuruyusler.some((y) => (y.beklenen.yuru as { out: boolean }).out)).toBe(true)
    const kayit = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/kaynak-izi/kayit.json'), 'utf8')) as { kayitlar: { kod: string }[] }
    const kodlar = new Set(kayit.kayitlar.map((k) => k.kod))
    for (const [ad, s] of Object.entries(V.sabitler)) {
      expect([ad, KAYNAK_IZI_DESENI.test(s.kaynakIzi)]).toEqual([ad, true])
      expect([ad, kodlar.has(s.kaynakIzi)]).toEqual([ad, true])
    }
  })

  test.each(V.yuruyusler.map((y) => [`${y.anlik} ${y.sembol} $${y.usd}`, y] as const))('V1 · defter yürüyüşü + başa baş birebir · %s', (_ad, y) => {
    const d = yanittanSonuc(anlik(y.anlik).dolum.find((x) => x.sembol === y.sembol)!) as Extract<DerinlikSonucu, { durum: 'VAR' }>
    const w = defterYuru(d.defter, y.usd, S.fee)
    expect(w).toEqual(y.beklenen.yuru)
    expect(basaBas(w, y.usd)).toEqual(y.beklenen.basabas)
  })

  test.each(V.anliklar.map((a) => [a.id, a] as const))('V2 · parite seçimi pilotunkiyle aynı · %s', (_id, a) => {
    const kanit = a.secim.map((y) => {
      const r = yanittanSonuc(y)
      return r.durum === 'VAR'
        ? { sembol: y.sembol, sonuc: 'VAR' as const, alis: r.defter.bids.length, satis: r.defter.asks.length, alindiMs: y.alindiMs }
        : { sembol: y.sembol, sonuc: 'SEMBOL_YOK' as const, alis: 0, satis: 0, alindiMs: null }
    })
    const secilen = pariteSec(S.grup, kanit, S.secimMinAlis)
    expect(secilen).toEqual(a.pilotSecimi)
    expect([...secilen].sort()).toEqual([...a.pilotSutunlari].sort())
  })

  test.each(V.turlar.map((t) => [`${t.anlik} ${t.ad}`, t] as const))('V3 · tur uçtan uca (işleyici → motor) = pilot ekranı · %s', async (_ad, t) => {
    const a = anlik(t.anlik)
    const saat = new Saat(a.secim[0].alindiMs - 1000)
    const { motor, sefer } = motorKur(saat)
    const uykular: number[] = []
    const kayit: Kayit[] = []
    const dep = bagimliliklar(saat, kayitliDerinlik(a, saat, kayit), uykular)

    const acik = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: `t:${t.ad}` }, dep)
    expect(acik.durum).toBe('BEKLIYOR')
    expect(acik.oyuncuKarari).toBe(false)
    // S-P07 (a): tur satırının sembolü GÖSTERİM sırasıyla (grup sırası istemciye gitmez); küme pilotun seçimi
    expect(acik.sembol).toBe((acik.durumVerisi as { sira: string[] }).sira.join(','))
    expect(acik.sembol.split(',').sort()).toEqual([...a.pilotSecimi].sort())
    expect(acik.aralik).toBe('-')

    saat.ms = a.kilitMs
    const tur = await likiditeKilitle(motor, { turId: acik.id, govde: { tahminler: t.tahmin } }, dep)
    expect(tur.durum).toBe('KAPANDI')
    expect(tur.gecisler).toEqual([['BEKLIYOR', 'ACIK'], ['ACIK', 'KAPANDI']])
    expect(tur.oyuncuKarari).toBe(true)
    expect(tur.kararAniMs).toBe(a.kilitMs) // seri günü = kilit anı (oyuncunun kararı)
    expect(tur.kapatan).toBe('OYUNCU')
    expect(bitenDeneyimMi(tur)).toBe(true)
    // kilitten KILIT_SN sonra, o andan önceki defter kabul edilmeden
    expect(uykular).toEqual([3000])
    const dolumIstekleri = kayit.filter((k) => k.limit === 500)
    expect(dolumIstekleri.map((k) => k.enErkenMs)).toEqual(dolumIstekleri.map(() => a.kilitMs + 3000))
    expect(dolumIstekleri.every((k) => k.ms >= a.kilitMs + 3000)).toBe(true)

    const r = tur.sonuc as unknown as LikiditeTurSonucu
    expect(Object.fromEntries(r.semboller.map((x) => [x.sym, x.p]))).toEqual(t.beklenen.puanlar)
    expect(r.puan).toBe(t.beklenen.puan)
    expect(r.puanTavani).toBe(300)
    expect(r.sira).toBe(t.beklenen.sira)
    // ücret toplamı: pilot "FEE · 0.1%" satırı (−Σ brüt × FEE)
    expect(usdMetni(-r.semboller.reduce((s, x) => s + x.fee, 0))).toBe(t.beklenen.ucretToplami)
    for (const x of r.semboller) {
      expect(t.beklenen.ekran[x.sym]['LEVELS EATEN'].split(' ')[0]).toBe(String(x.lv))
      const y = V.yuruyusler.find((v) => v.anlik === t.anlik && v.sembol === x.sym && v.usd === S.tutar)!.beklenen.yuru as { fee: number; cost: number; slip: number }
      expect([x.fee, x.cost, x.slip]).toEqual([y.fee, y.cost, y.slip])
      expect(x.ucretP1x).toBe(dolardanP1x(y.fee))
      expect(x.kaymaP1x).toBe(dolardanP1x(y.cost))
    }
    // sonuç cümlesi: dal + pariteler + oranlar pilotun cümlesinde
    const c = r.cumle
    const cumle = t.beklenen.cumle
    const dal = /^All three within/.test(cumle) ? 'ikiKatIcinde' : /The book gave only/.test(cumle) ? 'kaymaAz' : 'kaymaFazla'
    expect(c.anahtar).toBe(dal)
    if (c.anahtar === 'ikiKatIcinde') {
      expect(cumle).toContain(`${c.ince} gave`)
      expect(cumle).toContain(`${c.kalinKipirdamadi ? '>' : ''}${katMetni(c.oran)}× the push`)
    } else {
      expect(cumle).toContain(`on ${c.kotu}.`)
      expect(cumle).toContain(`${c.katAltSinir ? '>' : ''}${katMetni(c.kat)}× more`)
    }
    expect(cumle.includes(`${c.kalin} barely moved`)).toBe(c.kalinAyri && c.kalinKipirdamadi)
    expect(cumle.includes(`10,000 on ${c.kalin}`)).toBe(c.kalinAyri && !c.kalinKipirdamadi)

    // dolum kaydı: parite başına bir satış, gerçek defterin anı; net = −(kayma + ücret)
    expect(tur.dolumlar.map((d) => [d.yon, d.kaynak])).toEqual(a.pilotSecimi.map((s) => ['SELL', `depth-500:${a.dolum.find((x) => x.sembol === s)!.alindiMs}`]))
    expect(tur.ucretP1x).toBe(r.ucretP1x)
    expect(tur.netP1x).toBe(-(r.kaymaP1x + r.ucretP1x))
    expect(motor.seferler.get(sefer.id)!.bakiyeP1x).toBe(tur.netP1x!) // KARAR 39: başlangıç 0, bakiye = Σ net
  })
})

// ═══ K — KURAL (sentetik girdi; vektör değil) ═══════════════════════════════

/** SENTETİK defter: gerçek veride elde edilemeyen sınırlar için (kural testi). */
function sentetik(sembol: string, limit: number, alindiMs: number, bids: [number, number][], asks: [number, number][]): DerinlikSonucu {
  return { durum: 'VAR', defter: { sembol, limit, alindiMs, kaynak: 'sentetik', lastUpdateId: 1, bids, asks } }
}
const KALIN: [number, number][] = [[10, 5000], [9.99, 5000], [9.98, 5000], [9.97, 5000], [9.96, 5000]]
const SATIS: [number, number][] = [[10.01, 5000]]

describe('K · kurallar ve sınırlar', () => {
  const A1 = () => anlik('A1')

  async function acikTur(saat: Saat, derinlik?: LikiditeBagimliliklari['derinlik']) {
    const { motor, sefer } = motorKur(saat)
    const dep = bagimliliklar(saat, derinlik ?? kayitliDerinlik(A1(), saat))
    const tur = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: 'k' }, dep)
    return { motor, sefer, dep, tur }
  }

  test('K1 · seçim: sembol yok (4xx) ve ince defter (< SECIM_MIN_ALIS alış) → gruptaki sıradaki aday; pilot sırasıyla sorulur', async () => {
    const saat = new Saat(1_000_000)
    const sorulan: string[] = []
    const derinlik: LikiditeBagimliliklari['derinlik'] = async (s, limit) => {
      sorulan.push(`${s}:${limit}`)
      if (s === 'ATOMUSDT') return { durum: 'SEMBOL_YOK', http: 400 }
      if (s === 'ALGOUSDT') return sentetik(s, limit, saat.ms, KALIN.slice(0, 4), SATIS) // 4 alış: ince
      if (s === 'QUICKUSDT') return sentetik(s, limit, saat.ms, KALIN, []) // satış yok: ince
      return sentetik(s, limit, saat.ms, KALIN, SATIS)
    }
    const { tur } = await acikTur(saat, derinlik)
    // X297: gruplar artık AYNI ANDA sorulur → küresel sıra değil, GRUP İÇİ pilot sırası + aynı aday kümesi çivilenir
    // (eski beklenti tek düz dizi: BTC, ATOM, ALGO, XTZ, QUICK, GTC — sıralı yolun zaman sırası). Seçim kanıtı yine grup sırasında.
    expect([...sorulan].sort()).toEqual(['ALGOUSDT:100', 'ATOMUSDT:100', 'BTCUSDT:100', 'GTCUSDT:100', 'QUICKUSDT:100', 'XTZUSDT:100'])
    expect(sorulan.filter((x) => ['ATOMUSDT', 'ALGOUSDT', 'XTZUSDT'].includes(x.split(':')[0]))).toEqual(['ATOMUSDT:100', 'ALGOUSDT:100', 'XTZUSDT:100'])
    expect(sorulan.filter((x) => ['QUICKUSDT', 'GTCUSDT', 'DGBUSDT', 'BNTUSDT'].includes(x.split(':')[0]))).toEqual(['QUICKUSDT:100', 'GTCUSDT:100'])
    expect(tur.sembol).toBe((tur.durumVerisi as { sira: string[] }).sira.join(',')) // S-P07 (a): gösterim sırası
    expect([...(tur.durumVerisi as { sira: string[] }).sira].sort()).toEqual(['BTCUSDT', 'GTCUSDT', 'XTZUSDT'])
  })

  test('K2 · seçimde bağlantı yok (OFFLINE) → 409 MARKET_OFFLINE, tur AÇILMAZ', async () => {
    const saat = new Saat(1_000_000)
    const { motor, sefer } = motorKur(saat)
    const dep = bagimliliklar(saat, async (s, limit) => (s === 'ATOMUSDT' ? { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' } : sentetik(s, limit, saat.ms, KALIN, SATIS)))
    await expect(likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: 'k' }, dep)).rejects.toMatchObject({ kod: 'MARKET_OFFLINE', http: 409 })
    expect(motor.turlar.size).toBe(0)
  })

  test('K3 · hiçbir grupta dolu defter yok → MARKET_OFFLINE; birinde varsa tur o pariteyle açılır (pilot)', async () => {
    const saat = new Saat(1_000_000)
    const { motor, sefer } = motorKur(saat)
    const yok = bagimliliklar(saat, async () => ({ durum: 'SEMBOL_YOK', http: 400 }))
    await expect(likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: 'k' }, yok)).rejects.toMatchObject({ kod: 'MARKET_OFFLINE' })
    const tek = bagimliliklar(saat, async (s, limit) => (s === 'BTCUSDT' ? sentetik(s, limit, saat.ms, KALIN, SATIS) : { durum: 'SEMBOL_YOK', http: 400 }))
    const tur = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: 'k2' }, tek)
    expect(tur.sembol).toBe('BTCUSDT')
  })

  test('K4 · oyuncu gövdesi: tur gövdesi boş olmalı; kilit yalnız tahmin taşır (defter/saat gönderemez); tahmin merdivende ve parite başına bir', async () => {
    const saat = new Saat(A1().secim[0].alindiMs)
    const { motor, sefer, dep, tur } = await acikTur(saat)
    await expect(likiditeTurAc(motor, { seferId: sefer.id, govde: { semboller: ['BTCUSDT'] }, idemKey: 'x' }, dep)).rejects.toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    const iyi = { BTCUSDT: 0.001, ATOMUSDT: 0.1, QUICKUSDT: 0.1 }
    const kotuler: unknown[] = [
      { tahminler: { ...iyi, BTCUSDT: 0.3 } }, // merdivende yok
      { tahminler: { BTCUSDT: 0.001, ATOMUSDT: 0.1 } }, // eksik parite
      { tahminler: { ...iyi, ETHUSDT: 0.1 } }, // fazla parite
      { tahminler: iyi, defterler: [] }, // defter taşıyamaz
      { tahminler: iyi, kilitMs: 1 }, // saat taşıyamaz
      { asama: 'dolum', defterler: [] }, // iç karar oyuncudan gelemez
    ]
    for (const govde of kotuler) {
      await expect(likiditeKilitle(motor, { turId: tur.id, govde }, dep)).rejects.toMatchObject({ kod: 'INVALID_DECISION' })
    }
    expect(motor.turlar.get(tur.id)!.durum).toBe('BEKLIYOR')
    expect(motor.turlar.get(tur.id)!.oyuncuKarari).toBe(false)
  })

  test('K5 · kilit iki kez olmaz (WINDOW_CLOSED); kapanmış tura karar yok (ROUND_CLOSED)', async () => {
    const saat = new Saat(A1().secim[0].alindiMs)
    const { motor, tur } = await acikTur(saat)
    const tahminler = { BTCUSDT: 0.001, ATOMUSDT: 0.1, QUICKUSDT: 0.1 }
    motor.kararVer(tur.id, { asama: 'kilit', tahminler }, null)
    expect(() => motor.kararVer(tur.id, { asama: 'kilit', tahminler }, null)).toThrow(expect.objectContaining({ kod: 'WINDOW_CLOSED', http: 409 }))
    saat.ms = A1().kilitMs
    const yeni = await acikTur(saat)
    await likiditeKilitle(yeni.motor, { turId: yeni.tur.id, govde: { tahminler } }, yeni.dep)
    await expect(likiditeKilitle(yeni.motor, { turId: yeni.tur.id, govde: { tahminler } }, yeni.dep)).rejects.toMatchObject({ kod: 'ROUND_CLOSED' })
  })

  test('K6 · dolum defteri alınamazsa tur VOID (KARAR 33): kayıt kalır, bakiye/seri yok, tahmin yok', async () => {
    const saat = new Saat(A1().secim[0].alindiMs)
    const kayitli = kayitliDerinlik(A1(), saat)
    const { motor, sefer, tur } = await acikTur(saat, kayitli)
    saat.ms = A1().kilitMs
    const dep = bagimliliklar(saat, async (s, limit, o) => (limit === 500 && s === 'QUICKUSDT' ? { durum: 'OFFLINE', sebep: 'BAG' } : kayitli(s, limit, o)))
    const son = await likiditeKilitle(motor, { turId: tur.id, govde: { tahminler: { BTCUSDT: 0.001, ATOMUSDT: 0.1, QUICKUSDT: 0.1 } } }, dep)
    expect(son.durum).toBe('VOID')
    expect(son.sonuc).toEqual({ void: 'depth-500 unavailable: QUICKUSDT BAG' })
    expect(son.dolumlar).toEqual([])
    expect(son.netP1x).toBeNull()
    expect(bitenDeneyimMi(son)).toBe(false)
    const s = motor.seferler.get(sefer.id)!
    expect([s.bakiyeP1x, s.bitenTur, s.durum]).toEqual([0, 0, 'ACIK']) // KARAR 39
  })

  test('K7 · dolumda boş defter (sentetik) → VOID "empty-book" (pilot: dolumda OFFLINE · tur puanlanmadı)', async () => {
    const saat = new Saat(A1().secim[0].alindiMs)
    const kayitli = kayitliDerinlik(A1(), saat)
    const { motor, tur } = await acikTur(saat, kayitli)
    saat.ms = A1().kilitMs
    const dep = bagimliliklar(saat, async (s, limit, o) => (limit === 500 && s === 'ATOMUSDT' ? sentetik(s, 500, saat.ms, [], SATIS) : kayitli(s, limit, o)))
    const son = await likiditeKilitle(motor, { turId: tur.id, govde: { tahminler: { BTCUSDT: 0.001, ATOMUSDT: 0.1, QUICKUSDT: 0.1 } } }, dep)
    expect(son.durum).toBe('VOID')
    expect(son.sonuc).toEqual({ void: 'empty-book', sembol: 'ATOMUSDT' })
    expect(bitenDeneyimMi(son)).toBe(false)
  })

  test('K8 · kalıp: kilitten KILIT_SN önce alınmış ya da gelecekten gelen defter dolum veremez; kilitsiz dolum yok', async () => {
    const a = A1()
    const saat = new Saat(a.secim[0].alindiMs)
    const { motor, tur } = await acikTur(saat)
    const defterler = () => a.dolum.map((y) => (yanittanSonuc(y) as Extract<DerinlikSonucu, { durum: 'VAR' }>).defter)
    expect(() => motor.kararVer(tur.id, { asama: 'dolum', defterler: defterler() }, null)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    saat.ms = a.kilitMs
    motor.kararVer(tur.id, { asama: 'kilit', tahminler: { BTCUSDT: 0.001, ATOMUSDT: 0.1, QUICKUSDT: 0.1 } }, null)
    saat.ms = a.kilitMs + 10_000
    const erken = defterler().map((d) => ({ ...d, alindiMs: a.kilitMs + 2999 }))
    expect(() => motor.kararVer(tur.id, { asama: 'dolum', defterler: erken }, null)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    const gelecek = defterler().map((d) => ({ ...d, alindiMs: a.kilitMs + 10_001 }))
    expect(() => motor.kararVer(tur.id, { asama: 'dolum', defterler: gelecek }, null)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    const sig = defterler().map((d) => ({ ...d, limit: 100 }))
    expect(() => motor.kararVer(tur.id, { asama: 'dolum', defterler: sig }, null)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(motor.turlar.get(tur.id)!.durum).toBe('ACIK')
    expect(motor.kararVer(tur.id, { asama: 'dolum', defterler: defterler() }, null).durum).toBe('KAPANDI')
  })

  test('K9 · P07 mumla ilerlemez (sunucu oyuncu yokken bir şey yapmaz); turAc idempotent', async () => {
    const saat = new Saat(A1().secim[0].alindiMs)
    const { motor, sefer, dep, tur } = await acikTur(saat)
    saat.ms += 3_600_000
    const mum = { openTime: saat.ms - 120_000, open: 1, high: 1, low: 1, close: 1, volume: 1, closeTime: saat.ms - 60_001 }
    expect(motor.mumlariIsle(tur.id, [mum]).durum).toBe('BEKLIYOR')
    const ayni = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: 'k' }, dep)
    expect(ayni.id).toBe(tur.id)
    expect(motor.turlar.size).toBe(1)
  })

  test('K10 · sefer TUR turda biter (BITTI); ders bakiyesi = 0 + Σ tur net (KARAR 39: TUTAR tur başına satış tutarı, bakiye değil)', async () => {
    const a = A1()
    const saat = new Saat(a.secim[0].alindiMs)
    const { motor, sefer } = motorKur(saat)
    let toplam = 0
    for (let i = 0; i < S.tur; i++) {
      saat.ms = a.secim[0].alindiMs
      const dep = bagimliliklar(saat, kayitliDerinlik(a, saat))
      const tur = await likiditeTurAc(motor, { seferId: sefer.id, govde: {}, idemKey: `r${i}` }, dep)
      saat.ms = a.kilitMs
      const son = await likiditeKilitle(motor, { turId: tur.id, govde: { tahminler: { BTCUSDT: 0.001, ATOMUSDT: 0.1, QUICKUSDT: 0.05 } } }, dep)
      toplam += son.netP1x!
    }
    const s = motor.seferler.get(sefer.id)!
    expect([s.durum, s.bitenTur, s.hedefTur]).toEqual(['BITTI', 3, 3])
    expect(s.bakiyeP1x).toBe(toplam)
    expect(likiditeSeferAyari(SABITLER)).toEqual({ hedefTur: S.tur, baslangicP1x: 0 })
    expect(toplam).toBeLessThan(0)
  })

  test('K11 · sabitler: eksik ya da bozuk sabit uydurulmaz (hata)', () => {
    const { MERDIVEN: _m, ...eksik } = SABITLER
    expect(() => likiditeSabitleri(eksik)).toThrow(/MERDIVEN/)
    expect(() => likiditeSabitleri({ ...SABITLER, MERDIVEN: { deger: '0.1,0.01', kaynakIzi: 'EP3NEJB4' } })).toThrow(/artan/)
    expect(() => likiditeSabitleri({ ...SABITLER, GRUP: { deger: 'BTCUSDT|atom', kaynakIzi: 'FKFSJ7D8' } })).toThrow(/GRUP/)
    expect(() => likiditeSabitleri({ ...SABITLER, TUTAR: { deger: 0, kaynakIzi: 'BK69CW0G' } })).toThrow(/TUTAR/)
    expect(likiditeKalibi.canliFiyatGerekir).toBe(false)
  })

  test('K12 · defter biçimi: kesişik, sırasız, sıfır adet → bozuk; boş taraf biçim hatası değil', () => {
    expect(defterBiciminiDenetle({ bids: KALIN, asks: SATIS })).toBeNull()
    expect(defterBiciminiDenetle({ bids: [], asks: [] })).toBeNull()
    expect(defterBiciminiDenetle({ bids: [[10.02, 1]], asks: SATIS })).toMatch(/kesişik/)
    expect(defterBiciminiDenetle({ bids: [[9, 1], [10, 1]], asks: [] })).toMatch(/sıralı/)
    expect(defterBiciminiDenetle({ bids: [[10, 1]], asks: [[11, 1], [11, 2]] })).toMatch(/sıralı/)
    expect(defterBiciminiDenetle({ bids: [[10, 0]], asks: [] })).toMatch(/pozitif/)
    expect(defterYuru({ bids: [], asks: SATIS }, 10_000, S.fee)).toBeNull()
  })

  test('K13 · TrainHatasi kodları istemciye tek satırdır (hata ekranı yok)', () => {
    const h = new TrainHatasi('MARKET_OFFLINE', 'x')
    expect([h.kod, h.http]).toEqual(['MARKET_OFFLINE', 409])
  })
})

// ═══ X297 — açılış seçimi: gruplar AYNI ANDA, grup içi SIRAYLA ══════════════

/** Elle çözülen sahte derinlik: her çağrı bekler; `coz(sembol, sonuc)` o çağrıyı bitirir. Uçuştaki çağrı sayısını tutar. */
function elleDerinlik() {
  const bekleyen = new Map<string, (r: DerinlikSonucu | Error) => void>()
  const sorulan: string[] = []
  let ucusta = 0
  let enCokUcusta = 0
  const derinlik: LikiditeBagimliliklari['derinlik'] = (sembol) =>
    new Promise<DerinlikSonucu>((coz, red) => {
      sorulan.push(sembol)
      ucusta += 1
      enCokUcusta = Math.max(enCokUcusta, ucusta)
      bekleyen.set(sembol, (r) => {
        ucusta -= 1
        bekleyen.delete(sembol)
        if (r instanceof Error) red(r)
        else coz(r)
      })
    })
  const bosalt = () => new Promise((r) => setImmediate(r))
  return {
    derinlik,
    sorulan,
    bekleyen: () => [...bekleyen.keys()].sort(),
    enCokUcusta: () => enCokUcusta,
    coz: async (sembol: string, r: DerinlikSonucu | Error) => {
      const f = bekleyen.get(sembol)
      if (!f) throw new Error(`bekleyen çağrı yok: ${sembol}`)
      f(r)
      await bosalt()
    },
    bosalt,
  }
}
const DOLU = (s: string): DerinlikSonucu => sentetik(s, 100, 1_000_000, KALIN, SATIS)
const INCE = (s: string): DerinlikSonucu => sentetik(s, 100, 1_000_000, [], SATIS) // QUICKUSDT'nin gerçek hâli: 0 alış

describe('X297 · P07 açılışı paralel (gruplar aynı anda; istek kümesi, ağırlık ve hata aynen)', () => {
  test('P1 · üç grubun ilk adayı AYNI ANDA uçuşta; grup içi sıradaki aday ancak öncekinin cevabından sonra; kanıt grup sırasında', async () => {
    const e = elleDerinlik()
    const p = likiditeAcisKarari(SABITLER, { derinlik: e.derinlik, rastgele: () => 0.5 })
    await e.bosalt()
    expect(e.bekleyen()).toEqual(['ATOMUSDT', 'BTCUSDT', 'QUICKUSDT']) // sıralı yolda burada yalnız BTCUSDT olurdu
    // Sığ grup önce cevap verir (ince defter) → GTCUSDT ancak şimdi sorulur; derin ve orta hâlâ uçuşta.
    await e.coz('QUICKUSDT', INCE('QUICKUSDT'))
    expect(e.bekleyen()).toEqual(['ATOMUSDT', 'BTCUSDT', 'GTCUSDT'])
    await e.coz('GTCUSDT', DOLU('GTCUSDT'))
    await e.coz('ATOMUSDT', DOLU('ATOMUSDT'))
    await e.coz('BTCUSDT', DOLU('BTCUSDT'))
    const k = await p
    expect(e.enCokUcusta()).toBe(3) // grup sayısı (3); tavan grup başına 1
    expect(e.sorulan.length).toBe(4) // sıralı yolla aynı istek sayısı → aynı ağırlık (4 × depth-100 = 20)
    expect(k.secim.map((x) => x.sembol)).toEqual(['BTCUSDT', 'ATOMUSDT', 'QUICKUSDT', 'GTCUSDT']) // cevap zamanı değil, pilot sırası
    expect([...k.sira].sort()).toEqual(['ATOMUSDT', 'BTCUSDT', 'GTCUSDT'])
    expect(e.bekleyen()).toEqual([])
  })

  test('P2 · hata yolu: iki grupta OFFLINE → grup sırasındaki İLKİ fırlatılır (sıralı yolun hatası), sonraki cevap önce gelse de; ret sızmaz', async () => {
    const sizan: unknown[] = []
    const dinle = (x: unknown) => sizan.push(x)
    process.on('unhandledRejection', dinle)
    try {
      const e = elleDerinlik()
      const p = likiditeAcisKarari(SABITLER, { derinlik: e.derinlik, rastgele: () => 0.5 })
      const sonuc = p.then(() => null, (h: TrainHatasi) => h)
      await e.bosalt()
      await e.coz('QUICKUSDT', { durum: 'OFFLINE', sebep: 'BAG' }) // zamanca İLK hata, ama sığ grup (3.)
      await e.coz('ATOMUSDT', { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' }) // orta grup (2.)
      expect(e.bekleyen()).toEqual(['BTCUSDT']) // OFFLINE grubu durdurur: ALGO/XTZ ve GTC sorulmaz
      await e.coz('BTCUSDT', DOLU('BTCUSDT'))
      const h = (await sonuc) as TrainHatasi
      expect(h).toBeInstanceOf(TrainHatasi)
      expect([h.kod, h.http, h.message]).toEqual(['MARKET_OFFLINE', 409, 'Order book unavailable'])
      expect(h.ayrinti).toEqual({ sembol: 'ATOMUSDT', sebep: 'HIZ_SINIRI' }) // QUICKUSDT · BAG değil
      await new Promise((r) => setTimeout(r, 20))
      expect(sizan).toEqual([])
    } finally {
      process.off('unhandledRejection', dinle)
    }
  })

  test('P3 · derin grup OFFLINE iken sonraki gruplar beklenmez: hata, önceki gruplar bitince HEMEN; beklenmedik istisna da aynı sırayla', async () => {
    const e = elleDerinlik()
    const p = likiditeAcisKarari(SABITLER, { derinlik: e.derinlik, rastgele: () => 0.5 })
    const sonuc = p.then(() => null, (h: unknown) => h)
    await e.bosalt()
    await e.coz('BTCUSDT', { durum: 'OFFLINE', sebep: 'BAG' })
    const h = (await sonuc) as TrainHatasi
    expect([h.kod, h.ayrinti]).toEqual(['MARKET_OFFLINE', { sembol: 'BTCUSDT', sebep: 'BAG' }])
    expect(e.bekleyen()).toEqual(['ATOMUSDT', 'QUICKUSDT']) // cevap onları beklemedi
    await e.coz('ATOMUSDT', new Error('soket koptu')) // sonradan gelen ret yutulur
    await e.coz('QUICKUSDT', DOLU('QUICKUSDT'))

    const e2 = elleDerinlik()
    const p2 = likiditeAcisKarari(SABITLER, { derinlik: e2.derinlik, rastgele: () => 0.5 }).then(() => null, (x: unknown) => x)
    await e2.bosalt()
    await e2.coz('ATOMUSDT', new Error('beklenmedik'))
    await e2.coz('QUICKUSDT', INCE('QUICKUSDT'))
    await e2.coz('BTCUSDT', DOLU('BTCUSDT'))
    expect(((await p2) as Error).message).toBe('beklenmedik') // sıralı yolda da BTC'den sonra bu istisna fırlardı
    expect(e2.bekleyen()).toEqual(['GTCUSDT'])
    await e2.coz('GTCUSDT', DOLU('GTCUSDT'))
  })
})

// ═══ D — DERİNLİK (Binance taklidi + gerçek Redis) ══════════════════════════

const axiosGet = (axios as unknown as { get: jest.Mock }).get
const HAM: HamDefter = { lastUpdateId: 42, bids: [['84680.88000000', '0.49951000'], ['84680.87000000', '0.00035000']], asks: [['84680.89000000', '1.20000000']] }
const cevap = (status: number, data: unknown, headers: Record<string, string> = {}) => ({ status, data, headers })
const ANAHTARLAR = ['BTCUSDT', 'ATOMUSDT'].flatMap((s) => [100, 500].map((l) => derinlikOnbellekAnahtari(s, l)))

describe('D · derinlik.ts (Binance depth REST)', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect()
  })
  afterAll(async () => {
    derinlikSpotRedisiniAyarla()
    await redisClient.del(ANAHTARLAR)
    await redisClient.quit()
  })
  beforeEach(async () => {
    axiosGet.mockReset()
    derinlikHizDurumunuSifirla()
    derinlikSpotRedisiniAyarla(sahteSpotRedis().r) // X52: ortak spot kapısı test başına bellek içi
    await redisClient.del(ANAHTARLAR)
  })

  test('D1 · 200 → sayılı defter; birincil kaynak data-api.binance.vision; anahtarsız; alınma anı saatten', async () => {
    axiosGet.mockResolvedValueOnce(cevap(200, HAM, { 'x-mbx-used-weight-1m': '30' }))
    const r = await derinlikAl('BTCUSDT', 500, { saat: () => 1_790_000_000_000 })
    expect(r).toEqual({ durum: 'VAR', defter: { sembol: 'BTCUSDT', limit: 500, alindiMs: 1_790_000_000_000, kaynak: 'data-api.binance.vision', lastUpdateId: 42, bids: [[84680.88, 0.49951], [84680.87, 0.00035]], asks: [[84680.89, 1.2]] } })
    expect(axiosGet).toHaveBeenCalledTimes(1)
    const [url, ayar] = axiosGet.mock.calls[0]
    expect(url).toBe(DERINLIK_KAYNAKLARI[0])
    expect(ayar.params).toEqual({ symbol: 'BTCUSDT', limit: 500 })
    expect(JSON.stringify(ayar.headers)).not.toMatch(/X-MBX-APIKEY/i)
    // S-P07 B3: ortak açık bağlantı ajanı (yeni TLS ≈ 2,3 sn; varsayılan ajan boş soketi 5 sn'de kapatır)
    expect(ayar.httpsAgent).toBe(BINANCE_AJANI)
  })

  test('D2 · önbellek: ömür = pilotun yenileme aralığı; ikinci istek kaynağa gitmez; enErkenMs sonrası eski defter kullanılmaz', async () => {
    axiosGet.mockResolvedValue(cevap(200, HAM, { 'x-mbx-used-weight-1m': '30' }))
    const t0 = 1_790_000_000_000
    await derinlikAl('BTCUSDT', 100, { saat: () => t0 })
    const ttl100 = await redisClient.pTTL(derinlikOnbellekAnahtari('BTCUSDT', 100))
    expect(ttl100).toBeGreaterThan(0)
    expect(ttl100).toBeLessThanOrEqual(DERINLIK_ONBELLEK_MS[100])
    const ikinci = await derinlikAl('BTCUSDT', 100, { saat: () => t0 + 500 })
    expect(axiosGet).toHaveBeenCalledTimes(1)
    expect(ikinci).toMatchObject({ durum: 'VAR', defter: { alindiMs: t0 } })

    await derinlikAl('BTCUSDT', 500, { saat: () => t0 })
    const ttl500 = await redisClient.pTTL(derinlikOnbellekAnahtari('BTCUSDT', 500))
    expect(ttl500).toBeGreaterThan(0)
    expect(ttl500).toBeLessThanOrEqual(DERINLIK_ONBELLEK_MS[500])
    const taze = await derinlikAl('BTCUSDT', 500, { enErkenMs: t0 + 3000, saat: () => t0 + 3100 })
    expect(axiosGet).toHaveBeenCalledTimes(3)
    expect(taze).toMatchObject({ durum: 'VAR', defter: { alindiMs: t0 + 3100 } })
  })

  test('D3 · 4xx (sembol yok) → iki kaynak da sorulur (pilot sırası) → SEMBOL_YOK; önbelleğe yazılmaz', async () => {
    axiosGet.mockResolvedValue(cevap(400, { code: -1121, msg: 'Invalid symbol.' }, { 'x-mbx-used-weight-1m': '105' }))
    expect(await derinlikAl('ATOMUSDT', 100, { saat: () => 1 })).toEqual({ durum: 'SEMBOL_YOK', http: 400 })
    expect(axiosGet.mock.calls.map((c) => c[0])).toEqual([...DERINLIK_KAYNAKLARI])
    expect(await redisClient.exists(derinlikOnbellekAnahtari('ATOMUSDT', 100))).toBe(0)
  })

  test('D4 · birincil kaynak koparsa yedek (api.binance.com) gerçek cevabı verir; ikisi de koparsa OFFLINE BAG', async () => {
    axiosGet.mockRejectedValueOnce(new Error('ECONNRESET')).mockResolvedValueOnce(cevap(200, HAM))
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => 5 })).toMatchObject({ durum: 'VAR', defter: { kaynak: 'api.binance.com' } })
    await redisClient.del(ANAHTARLAR)
    axiosGet.mockReset().mockRejectedValue(new Error('ETIMEDOUT'))
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => 5 })).toEqual({ durum: 'OFFLINE', sebep: 'BAG' })
  })

  test('D5 · 429 + Retry-After → o süre boyunca HİÇBİR kaynağa istek atılmaz (IP sınırı; OFFLINE HIZ_SINIRI, sembol yok sayılmaz); süre bitince yeniden', async () => {
    const t0 = 1_790_000_000_000
    // ağırlık başlığı düşük: tek sebep Retry-After olsun (tavan bu testi maskelemesin)
    axiosGet.mockResolvedValue(cevap(429, { code: -1003 }, { 'retry-after': '7', 'x-mbx-used-weight-1m': '10' }))
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => t0 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(axiosGet).toHaveBeenCalledTimes(1)
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => t0 + 6_999 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(axiosGet).toHaveBeenCalledTimes(1)
    axiosGet.mockReset().mockResolvedValue(cevap(200, HAM, { 'x-mbx-used-weight-1m': '5' }))
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => t0 + 67_000 })).toMatchObject({ durum: 'VAR' })
    expect(axiosGet).toHaveBeenCalledTimes(1)
  })

  test('D6 · 418 (Retry-After yok) → dakika sınırına kadar bekler', async () => {
    const t0 = 1_790_000_010_000 // dakikanın ortası
    axiosGet.mockResolvedValue(cevap(418, {}))
    expect(await derinlikAl('BTCUSDT', 500, { saat: () => t0 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    axiosGet.mockReset().mockResolvedValue(cevap(200, HAM))
    const sinir = (Math.floor(t0 / 60_000) + 1) * 60_000
    expect(await derinlikAl('BTCUSDT', 500, { saat: () => sinir - 1 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(axiosGet).not.toHaveBeenCalled()
    expect(await derinlikAl('BTCUSDT', 500, { saat: () => sinir })).toMatchObject({ durum: 'VAR' })
  })

  test('D7 · ağırlık tavanı: aynı dakikada kullanılan + istek > tavan → hiçbir kaynağa istek atılmaz; yeni dakikada atılır', async () => {
    const t0 = 1_790_000_040_000 // dakika başı
    axiosGet.mockResolvedValue(cevap(200, HAM, { 'x-mbx-used-weight-1m': String(AGIRLIK_TAVANI_DK - 5) }))
    await derinlikAl('BTCUSDT', 100, { saat: () => t0 })
    await redisClient.del(ANAHTARLAR)
    expect(axiosGet).toHaveBeenCalledTimes(1)
    // 5 sığar (= tavan), 25 sığmaz
    expect(await derinlikAl('ATOMUSDT', 500, { saat: () => t0 + 1 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(axiosGet).toHaveBeenCalledTimes(1)
    await derinlikAl('ATOMUSDT', 100, { saat: () => t0 + 2 })
    expect(axiosGet).toHaveBeenCalledTimes(2)
    await redisClient.del(ANAHTARLAR)
    axiosGet.mockResolvedValue(cevap(200, HAM, { 'x-mbx-used-weight-1m': '25' }))
    expect(await derinlikAl('ATOMUSDT', 500, { saat: () => t0 + 60_000 })).toMatchObject({ durum: 'VAR' })
  })

  test('D8 · bozuk gövde (sırasız / sayı-dize değil / kesişik) → OFFLINE BOZUK, önbelleğe yazılmaz; geçersiz sembol/limit isteğe dönüşmez', async () => {
    for (const govde of [
      { ...HAM, bids: [HAM.bids[1], HAM.bids[0]] },
      { ...HAM, bids: [[84680.88, 0.5]] },
      { ...HAM, asks: [['84680.00000000', '1.0']] },
      { bids: [], asks: [] },
    ]) {
      axiosGet.mockReset().mockResolvedValue(cevap(200, govde))
      expect(await derinlikAl('BTCUSDT', 100, { saat: () => 9 })).toEqual({ durum: 'OFFLINE', sebep: 'BOZUK' })
    }
    expect(await redisClient.exists(derinlikOnbellekAnahtari('BTCUSDT', 100))).toBe(0)
    axiosGet.mockReset()
    await expect(derinlikAl('BTC/USDT', 100)).rejects.toThrow(RangeError)
    await expect(derinlikAl('BTCUSDT', 1000)).rejects.toThrow(RangeError)
    expect(axiosGet).not.toHaveBeenCalled()
  })
})
