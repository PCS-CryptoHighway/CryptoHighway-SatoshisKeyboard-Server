/**
 * TRAIN · S-P16-2 — P16 (`itki`) sunucu işi + motor (DB). P16-PLAN-2026-11-06 §3 kabul S-P16-2 (b) (c) (f) (i).
 *
 *  · p16 işi 15m kapanışta: aynı kapanışta iki sembolde itki → `SYMS` sırasındaki ilki açılır, öteki «tek karar bekleyen
 *    çağrı» kapısına takılır (K2); bir sembolün penceresi delikliyse onda açılış yok, öteki semboller sürer (K3 b); aynı
 *    kapanış ikinci tikte işlenmez, idemKey çift açılış yapmaz; push P16 metniyle, son an = canlı örnek + 60 sn (K4).
 *  · oyuncu: istemci tur açma 400; liste dışı yol 400; seçim dört yoldan biri; süre sonrası 409; çevrimdışı 409.
 * Mumlar pilot birim vakası (elle hesaplanabilir sentetik dizi; ürün verisi değil).
 */
import axios from 'axios'
import fs from 'fs'
import os from 'os'
import path from 'path'

import prisma from '../../src/core/config/db'
import type { Mum } from '../../src/features/market/klines.service'
import { P16_SPOT_TAVANI, SPOT_BEKLE_ANAHTARI, spotAgirlikAnahtari } from '../../src/features/market/spot.butce'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import { itkiKalibi } from '../../src/features/sk-train/kalip/itki'
import { itkiEkiKur } from '../../src/features/sk-train/kalip.kayit'
import { binanceMumKaynagi } from '../../src/features/sk-train/mum.service'
import { p16BellekleriniSil } from '../../src/features/sk-train/p16.okuma'
import type { TrainSinyalBildirici, TrainTurOlayiBildirimi } from '../../src/features/sk-train/sinyal.service'
import { P16_YENIDEN_DENEME_MS, TrainSunucuIsleri } from '../../src/features/sk-train/sunucu.isleri'
import { TurServisi, type KayitliKalip, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'

const IV = 15 * 60_000
const T0 = 1793836800000 - 200 * IV
const iz = (deger: unknown, kaynakIzi = 'EKEHBYKZ') => ({ deger, kaynakIzi })
const SABITLER = {
  IV: iz('15m', 'MAVJMJWV'), ATR_N: iz(14), ATR_LOOK: iz(100), RANGE_K: iz(1.5), VOL_N: iz(20), VOL_K: iz(1), BODY_MIN: iz(0.7), M: iz(12),
  CALL_S: iz(60), ROUND: iz(6), SYMS: iz('BTCUSDT,ETHUSDT,SOLUSDT'), PIYASA_PENCERESI: iz(400),
}

function icerikKur(): TrainIcerigi {
  const metin = (dil: 'en' | 'tr') => ({
    baslik: dil === 'en' ? 'Test lesson X16' : 'Deneme dersi X16', vaat: dil === 'en' ? 'Impulse test' : 'İtki denemesi',
    nasilCalisir: dil === 'en' ? ['Only closes count.'] : ['Yalnız kapanışlar sayılır.'], sonucCumleleri: { isabet: dil === 'en' ? 'Hit.' : 'İsabet.' },
  })
  const ders = {
    id: 'X16', kavramlar: ['T024'], tur: 'KARAR', kalip: 'itki', yol: null, durum: 'yayinda', durumTr: 'onayli', icerikSurumu: 1, sabitler: SABITLER,
    metin: { en: metin('en'), tr: metin('tr') }, sorular: [], telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' }, pilotKaynagi: null,
  }
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-p16db-'))
  fs.mkdirSync(path.join(kok, 'dersler'))
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()))
  fs.writeFileSync(path.join(kok, 'index.json'), JSON.stringify({ surum: 1, yollar: [], ustalik: { onKosul: null, dersler: [] } }))
  fs.writeFileSync(path.join(kok, 'dersler', 'x16.json'), JSON.stringify(ders))
  return trainIcerigiOku(kok)
}
const ICERIK = icerikKur()

const mum = (i: number, o: number, h: number, l: number, c: number, v = 1): Mum => ({ openTime: T0 + i * IV, open: o, high: h, low: l, close: c, volume: v, closeTime: T0 + (i + 1) * IV - 1 })
const sakin = (n: number) => Array.from({ length: n }, (_, i) => mum(i, 100, 100.5, 99.5, 100))
const ITKI_I = 120
/** Sembol başına dizi: `itki` true → 120. mum yukarı itki; `delik` → 50. mum eksik. */
let diziler: Record<string, { itki: boolean; delik: boolean }> = {}
const dizi = (sym: string): Mum[] => {
  const d = diziler[sym] ?? { itki: false, delik: false }
  const k = [...sakin(ITKI_I), d.itki ? mum(ITKI_I, 100, 103.2, 99.9, 103, 3) : mum(ITKI_I, 100, 100.5, 99.5, 100)]
  return d.delik ? k.filter((_, i) => i !== 50) : k
}
const istekler: string[] = []
/** X37: sembolün sıradaki N okuması ağ hatası (`binanceMumKaynagi` hatada null döner); `atar` → istisna. */
let agHatasi: Record<string, { kalan: number; atar?: boolean }> = {}
const mumlar = {
  getir: async (sembol: string, _a: string, bas: number, limit: number) => {
    istekler.push(sembol)
    const h = agHatasi[sembol]
    if (h && h.kalan > 0) {
      h.kalan -= 1
      if (h.atar) throw new Error('ECONNRESET')
      return null
    }
    return dizi(sembol).filter((m) => m.openTime >= bas).slice(0, limit)
  },
}

let simdi = T0 + (ITKI_I + 1) * IV + 10_000 // itki mumu kapandı, hazır (MUM_GECIKME_MS 5 sn sonra)
let canliYasMs = 1_000
const canliFiyat = (sembol: string): CanliFiyat => ({ sembol, fiyat: 103, zamanMs: simdi - canliYasMs })
let canliVar = true
const kalip: KayitliKalip = { ...itkiKalibi, ...itkiEkiKur({ mumlar: async () => null, acikMum: async () => null }) } as KayitliKalip
const ortam = (): TurOrtami => ({
  db: prisma, saat: () => simdi, tazeMs: TAZE_MS,
  canli: { son: async (s) => (canliVar ? canliFiyat(s) : null) },
  kaliplar: () => [kalip], icerik: () => ICERIK,
  bildir: async () => undefined, pushIptal: async () => undefined, yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null }, mumlar: mumlar as never,
})
const svc = new TurServisi(ortam())
const bildirimler: TrainTurOlayiBildirimi[] = []
const bildirici = { sinyalPenceresiAcildi: async () => undefined, turOlayiAcildi: async (b: TrainTurOlayiBildirimi) => void bildirimler.push(b) } as TrainSinyalBildirici
let butce = true
const butceSoruldu: number[] = []
const yeniIsler = () => new TrainSunucuIsleri({
  db: prisma, servis: svc, icerik: () => ICERIK, mumlar: mumlar as never, canli: { son: async (s: string) => (canliVar ? canliFiyat(s) : null) } as never, tazeMs: TAZE_MS, bildirici,
  p16Butce: async (t) => (butceSoruldu.push(t), butce),
})
const UID = 'sk_train_p16db_oyuncu_01'

async function hata(f: () => Promise<unknown>): Promise<{ kod?: string; http?: number }> {
  try {
    await f()
  } catch (e) {
    return e as { kod?: string; http?: number }
  }
  throw new Error('hata bekleniyordu')
}

describe('D · P16 sunucu işi + motor (DB)', () => {
  beforeAll(async () => {
    await resetDatabase()
    await prisma.user.create({
      data: { id: UID, username: 'trp16db_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    })
  }, 60_000)
  afterAll(async () => {
    await prisma.$disconnect()
  })
  beforeEach(async () => {
    await prisma.skTrainDolum.deleteMany({})
    await prisma.skTrainTur.deleteMany({})
    await prisma.skTrainSefer.deleteMany({})
    simdi = T0 + (ITKI_I + 1) * IV + 10_000
    canliVar = true
    canliYasMs = 1_000
    diziler = {}
    istekler.length = 0
    bildirimler.length = 0
    agHatasi = {}
    butce = true
    butceSoruldu.length = 0
    p16BellekleriniSil()
  })

  it('aynı kapanışta BTC + ETH itki → SYMS sırasındaki ilki (BTC) açılır; ETH kapıya takılır (K2); aynı kapanış ikinci tikte işlenmez; push P16 + son an canlı + 60 sn (K4)', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false }, ETHUSDT: { itki: true, delik: false } }
    const { sefer } = await svc.seferAc(UID, 'X16', 'en')
    expect(sefer.hedefTur).toBeNull()
    // kart: iki üretici de `itki`yi kalıbın `kartItki`sinden okur; süre yok (sefer itki sayısıyla ölçülür)
    const kart = (await svc.dersler(UID, 'en')).find((d) => d.id === 'X16')!
    expect([kart.itki, kart.sure]).toEqual([{ sayi: 6, sembol: 3, aralik: '15m' }, null])
    const isler = yeniIsler()
    expect((await isler.tikle(new Date(simdi))).p16).toBe(1)
    const turlar = await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })
    expect(turlar.map((t) => [t.sembol, t.durum, t.kalip])).toEqual([['BTCUSDT', 'BEKLIYOR', 'itki']])
    expect(bildirimler.map((b) => [b.tur, b.yon, b.sembol, b.bitis.getTime()])).toEqual([['itki', 'LONG', 'BTCUSDT', simdi - 1_000 + 60_000]])
    const n = istekler.length
    expect((await isler.tikle(new Date(simdi + 2_000))).p16).toBe(0)
    expect(istekler.length).toBe(n) // kapanış işlendi: yeniden okunmaz
    // süre sonrası seçim 409 (P03 WINDOW_CLOSED sözü)
    simdi += 61_000
    expect(await hata(() => svc.kararVer(UID, turlar[0]!.id, { karar: { yol: 'DOGRUDAN' } }))).toMatchObject({ kod: 'WINDOW_CLOSED', http: 409 })
  })

  it('Ş1 · BTC delikli + ETH ve SOL aynı kapanışta itki → 120 tik boyunca TEK çağrı (ETH); okuma sayısı tik sayısından bağımsız (sembol başına 1)', async () => {
    diziler = { BTCUSDT: { itki: true, delik: true }, ETHUSDT: { itki: true, delik: false }, SOLUSDT: { itki: true, delik: false } }
    const { sefer } = await svc.seferAc(UID, 'X16', 'en')
    const isler = yeniIsler()
    let acilan = 0
    for (let i = 0; i < 120; i++) acilan += (await isler.tikle(new Date(simdi + i * 1_000))).p16
    expect(acilan).toBe(1)
    expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).map((t) => t.sembol)).toEqual(['ETHUSDT'])
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(1)
    expect(istekler.filter((s) => s === 'SOLUSDT').length).toBe(1)
  })

  it('Ş1 · canlı fiyat taze değilse mum okunmaz; geç açılış sınırı: kapanış + gecikme + 60 sn sonra canlı gelse de açılmaz', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false } }
    await svc.seferAc(UID, 'X16', 'en')
    canliYasMs = TAZE_MS + 1_000 // fiyat VAR ama bayat → okunmaz (yalnız varlık yetmez)
    const isler = yeniIsler()
    expect((await isler.tikle(new Date(simdi))).p16).toBe(0)
    expect(istekler).toEqual([])
    canliYasMs = 1_000
    canliVar = false
    await isler.tikle(new Date(simdi))
    expect(istekler).toEqual([])
    canliVar = true
    simdi = T0 + (ITKI_I + 1) * IV + 5_000 + 60_000 + 1_000
    expect((await isler.tikle(new Date(simdi))).p16).toBe(0)
    expect(istekler).toEqual([])
  })

  it('X37 (N7) · ağ hatası kapanışı yakmaz: P16_YENIDEN_DENEME_MS sonra TEK yeniden deneme çağrıyı açar; arada okuma yok; bütçe yalnız yeniden denemede sorulur', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false } }
    agHatasi = { BTCUSDT: { kalan: 1 } }
    const { sefer } = await svc.seferAc(UID, 'X16', 'en')
    const isler = yeniIsler()
    const t0 = simdi
    expect((await isler.tikle(new Date(t0))).p16).toBe(0)
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(1)
    expect(butceSoruldu).toEqual([])
    for (let i = 1; i < P16_YENIDEN_DENEME_MS / 1_000; i++) {
      simdi = t0 + i * 1_000
      expect((await isler.tikle(new Date(simdi))).p16).toBe(0)
    }
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(1) // pencere bekleniyor: okuma yok
    simdi = t0 + P16_YENIDEN_DENEME_MS
    expect((await isler.tikle(new Date(simdi))).p16).toBe(1)
    expect(butceSoruldu).toEqual([simdi])
    expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).map((t) => t.sembol)).toEqual(['BTCUSDT'])
    const t1 = simdi
    for (let i = 1; i <= 40; i++) {
      simdi = t1 + i * 1_000
      await isler.tikle(new Date(simdi))
    }
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(2) // kapanış işlendi: bir daha okunmaz
  })

  it('X37 · yeniden deneme de düşerse (istisna dahil) kapanış yanar: pencere boyunca üçüncü okuma yok; kaynak sağlam ama pencere delikliyse yeniden deneme YOK (K3 b aynen)', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false }, ETHUSDT: { itki: true, delik: true } }
    agHatasi = { BTCUSDT: { kalan: 2, atar: true } }
    await svc.seferAc(UID, 'X16', 'en')
    const isler = yeniIsler()
    let acilan = 0
    const t0 = simdi
    for (let i = 0; i < 60; i++) {
      simdi = t0 + i * 1_000 // canlı fiyat tikle birlikte taze
      acilan += (await isler.tikle(new Date(simdi))).p16
    }
    expect(acilan).toBe(0)
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(2)
    expect(istekler.filter((s) => s === 'ETHUSDT').length).toBe(1)
  })

  it('X37 · spot bütçesi kapalıyken yeniden deneme isteği gitmez; bütçe pencere içinde açılınca gider; geç açılış sınırı yeniden denemeyi de keser', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false }, ETHUSDT: { itki: true, delik: false } }
    agHatasi = { BTCUSDT: { kalan: 1 }, ETHUSDT: { kalan: 1 } }
    const { sefer } = await svc.seferAc(UID, 'X16', 'en')
    const isler = yeniIsler()
    const t0 = simdi
    await isler.tikle(new Date(t0))
    butce = false
    for (let i = 10; i < 20; i++) {
      simdi = t0 + i * 1_000
      expect((await isler.tikle(new Date(simdi))).p16).toBe(0)
    }
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(1)
    expect(butceSoruldu.length).toBeGreaterThan(0)
    butce = true
    simdi = t0 + 20_000
    expect((await isler.tikle(new Date(simdi))).p16).toBe(1) // BTC açılır; ETH kapıya takılır (K2)
    expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).map((t) => t.sembol)).toEqual(['BTCUSDT'])
    // geç açılış sınırı: hata alan kapanış, sınırdan sonra yeniden denenmez
    await prisma.skTrainTur.deleteMany({})
    await prisma.skTrainSefer.deleteMany({})
    agHatasi = { BTCUSDT: { kalan: 1 } }
    istekler.length = 0
    simdi = T0 + (ITKI_I + 2) * IV + 5_000 + 55_000 // bir sonraki kapanış, sınırdan 5 sn önce
    await svc.seferAc(UID, 'X16', 'en')
    const isler2 = yeniIsler()
    await isler2.tikle(new Date(simdi))
    const t1 = simdi
    for (let i = 1; i <= 30; i++) {
      simdi = t1 + i * 1_000
      await isler2.tikle(new Date(simdi))
    }
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(1)
  })

  it('BTC penceresi delikli → BTC\'de açılış yok, ETH itkisi açılır (K3 b)', async () => {
    diziler = { BTCUSDT: { itki: true, delik: true }, ETHUSDT: { itki: true, delik: false } }
    const { sefer } = await svc.seferAc(UID, 'X16', 'en')
    expect((await yeniIsler().tikle(new Date(simdi))).p16).toBe(1)
    expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).map((t) => t.sembol)).toEqual(['ETHUSDT'])
  })

  it('X52 (N1) · kapı–ayırma yarışı: yeniden deneme bütçe/bekleme reddiyle düşerse kapanış YANMAZ, kapı açılmasına kalan süre kadar ertelenir; kapı açıkken düşen yeniden deneme yine yanar (X37)', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false } }
    agHatasi = { BTCUSDT: { kalan: 2 } } // ilk okuma + yeniden deneme düşer
    let bekleMs = 0
    const sorulan: number[] = []
    const { sefer } = await svc.seferAc(UID, 'X16', 'en')
    const isler = new TrainSunucuIsleri({
      db: prisma, servis: svc, icerik: () => ICERIK, mumlar: mumlar as never, canli: { son: async (s: string) => (canliVar ? canliFiyat(s) : null) } as never, tazeMs: TAZE_MS, bildirici,
      p16Butce: async () => true, // kapı «açık» dedi …
      p16BekleMs: async (t) => (sorulan.push(t), bekleMs),
    })
    const t0 = simdi
    await isler.tikle(new Date(t0))
    simdi = t0 + P16_YENIDEN_DENEME_MS
    bekleMs = 7_000 // … ama ayırma reddetti (yarış): kapı şimdi 7 sn kapalı
    expect((await isler.tikle(new Date(simdi))).p16).toBe(0)
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(2)
    bekleMs = 0
    for (let i = 1; i < 7; i++) {
      simdi = t0 + P16_YENIDEN_DENEME_MS + i * 1_000
      expect((await isler.tikle(new Date(simdi))).p16).toBe(0)
    }
    expect(istekler.filter((s) => s === 'BTCUSDT').length).toBe(2) // ertelenen süre dolmadan okuma yok
    simdi = t0 + P16_YENIDEN_DENEME_MS + 7_000
    expect((await isler.tikle(new Date(simdi))).p16).toBe(1) // yanmadı: kapı açılınca okudu, çağrı açıldı
    expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).map((t) => t.sembol)).toEqual(['BTCUSDT'])
    expect(sorulan.length).toBeGreaterThanOrEqual(2)
    // kapı açıkken (bekleMs 0) düşen yeniden deneme: X37 gibi yanar
    await prisma.skTrainTur.deleteMany({})
    await prisma.skTrainSefer.deleteMany({})
    p16BellekleriniSil()
    istekler.length = 0
    const isler2 = new TrainSunucuIsleri({
      db: prisma, servis: svc, icerik: () => ICERIK, mumlar: mumlar as never, canli: { son: async (s: string) => (canliVar ? canliFiyat(s) : null) } as never, tazeMs: TAZE_MS, bildirici,
      p16Butce: async () => true, p16BekleMs: async () => 0,
    })
    simdi = t0
    agHatasi = { BTCUSDT: { kalan: 2 } }
    await svc.seferAc(UID, 'X16', 'en')
    let acilan = 0
    for (let i = 0; i < 60; i++) {
      simdi = t0 + i * 1_000
      acilan += (await isler2.tikle(new Date(simdi))).p16
    }
    expect([acilan, istekler.filter((s) => s === 'BTCUSDT').length]).toEqual([0, 2])
  })

  it('X43 (N1/N2) · P16 işi İLK okumayı da ortak spot kapısından yapar (p16Mumlar): sayaç tavanda → istek yok, kapanış yanmaz; açılınca yeniden deneme okur ve sayaca yazar; 429 → Retry-After beklemesi; ortak `mumlar` P16 için kullanılmaz', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false } }
    const depo = new Map<string, string>()
    const art = async (k: string, n: number) => { const v = Number(depo.get(k) ?? 0) + n; depo.set(k, String(v)); return v }
    const redis = { get: async (k: string) => depo.get(k) ?? null, set: async (k: string, v: string) => (depo.set(k, v), 'OK'), incrBy: art, decrBy: (k: string, n: number) => art(k, -n), pExpire: async () => true }
    const p16Mumlar = binanceMumKaynagi('https://data-api.binance.vision/api/v3/klines', { redis: redis as never, saat: () => simdi, tavan: P16_SPOT_TAVANI, ne: 'p16-klines', kapi: 'spot' })
    let cevap: 'tamam' | '429' = 'tamam'
    const get = jest.spyOn(axios, 'get').mockImplementation(async (_u: string, c?: { params?: { symbol: string; startTime: number; limit: number } }) => {
      if (cevap === '429') throw Object.assign(new Error('429'), { response: { status: 429, headers: { 'retry-after': '7' } } })
      const p = c!.params!
      return { status: 200, headers: { 'x-mbx-used-weight-1m': '9' }, data: dizi(p.symbol).filter((m) => m.openTime >= p.startTime).slice(0, p.limit).map((m) => [m.openTime, String(m.open), String(m.high), String(m.low), String(m.close), String(m.volume), m.closeTime]) }
    })
    try {
      const { sefer } = await svc.seferAc(UID, 'X16', 'en')
      const isler = new TrainSunucuIsleri({
        db: prisma, servis: svc, icerik: () => ICERIK, mumlar: mumlar as never, canli: { son: async (s: string) => (canliVar ? canliFiyat(s) : null) } as never, tazeMs: TAZE_MS, bildirici,
        p16Butce: async (t) => (butceSoruldu.push(t), butce), p16Mumlar,
      })
      const t0 = simdi
      depo.set(spotAgirlikAnahtari(t0), String(P16_SPOT_TAVANI - 1)) // ilk okuma: ayırma tavanı geçer
      expect((await isler.tikle(new Date(t0))).p16).toBe(0)
      expect([get.mock.calls.length, depo.get(spotAgirlikAnahtari(t0))]).toEqual([0, String(P16_SPOT_TAVANI - 1)]) // istek yok, ayırma geri alındı
      depo.clear()
      simdi = t0 + P16_YENIDEN_DENEME_MS
      expect((await isler.tikle(new Date(simdi))).p16).toBe(1) // kapanış yanmadı: yeniden deneme okudu
      expect(get.mock.calls.length).toBeGreaterThan(0)
      expect(Number(depo.get(spotAgirlikAnahtari(simdi)))).toBe(9 + 2 * (get.mock.calls.length - 1)) // ilk okuma 2 → başlık 9'a düzeltir; sonrakiler +2 (başlık küçük: sayaç set ile ezilmez)
      expect((await prisma.skTrainTur.findMany({ where: { seferId: sefer.id } })).map((t) => t.sembol)).toEqual(['BTCUSDT'])
      expect(istekler).toEqual([]) // ortak `mumlar` (P02/P03/P05) P16 için okunmadı
      cevap = '429'
      expect(await p16Mumlar.getir('ETHUSDT', '15m', T0, 1)).toBeNull()
      expect(Number(depo.get(SPOT_BEKLE_ANAHTARI))).toBe(simdi + 7_000)
      const n = get.mock.calls.length
      cevap = 'tamam'
      expect(await p16Mumlar.getir('ETHUSDT', '15m', T0, 1)).toBeNull() // bekleme sürüyor: kaynağa gidilmez
      expect(get.mock.calls.length).toBe(n)
    } finally {
      get.mockRestore()
    }
  })

  it('oyuncu: istemci tur açma 400; liste dışı yol 400; dört yoldan biri kabul; süre sonrası 409; çevrimdışı 409', async () => {
    diziler = { BTCUSDT: { itki: true, delik: false } }
    const { sefer } = await svc.seferAc(UID, 'X16', 'en')
    await yeniIsler().tikle(new Date(simdi))
    const t = (await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } }))
    expect(await hata(() => svc.turAc(UID, sefer.id, { karar: {} }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(await hata(() => svc.kararVer(UID, t.id, { karar: { yol: 'KARARSIZ' } }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    canliVar = false
    expect(await hata(() => svc.kararVer(UID, t.id, { karar: { yol: 'GERI_TEST' } }))).toMatchObject({ kod: 'MARKET_OFFLINE', http: 409 })
    canliVar = true
    const d = await svc.kararVer(UID, t.id, { karar: { yol: 'GERI_TEST' } })
    expect([d.durum, (d.gorunurDurum as { yol: string }).yol, d.dolumlar]).toEqual(['ACIK', 'GERI_TEST', []])
  })
})
