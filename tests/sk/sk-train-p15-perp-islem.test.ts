/**
 * TRAIN · S-P15-M — `usdm-perp-islem` piyasası (P15-PLAN-2026-11-06 d1 §3 ders 10 · E1 · K3 · kabul S-P15-M).
 *
 *  A — kaynak: perp SON-İŞLEM mumu `fapi/v1/klines` (mark değil) · alıcı taker payı `[9] ÷ [5]` ayrı okuma
 *      (paylaşılan `Mum` tipi genişlemez; v = 0 / açılış uyuşmazlığı / ağ hatası → null).
 *  H — mum hattı: P15 turu genel grup yolunda, kendi kaynağıyla (`HatEki.perpIslem`); aynı sembol/aralıktaki
 *      spot turla grup paylaşmaz; P08 `perpTuru`'na (1m mark + funding) girmez; kaynak yoksa VOID yok; eksik
 *      mum → GERI_DOLUM_DENEME → VOID «veri yok».
 *  S — TurServisi (DB): dokuz dalın her birinde canlı = perp son işlem, mumlar = perp son-işlem kaynağı,
 *      **mark hiç okunmaz**, spot kaynak sorulmaz; mark bayatlığı OFFLINE yapmaz; `kopusTara` perp tazeliği;
 *      `kararVerSunucu` iç kararı oyuncusuz yazar (bayat canlı 409 değil).
 *
 * P08 (`usdm-perp`) dalları dokunulmadı: `sk-train-p08-perp` · `sk-train-kalip-p08` değişmeden yeşil (kabul e).
 * Ders/kalıp fikstürü TEST İKİZİDİR (ürün kalıbı S-P15-2). Mumlar uydurma değil: `vektorler/atr.json`
 * (gerçek Binance 15m kaydı) — burada yalnız hangi KAYNAĞIN sorulduğu ölçülür.
 */
import fs from 'fs'
import os from 'os'
import path from 'path'

import axios from 'axios'

import prisma from '../../src/core/config/db'
import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import {
  GERI_DOLUM_DENEME,
  MumHatti,
  PERP_ISLEM_ONEKI,
  VOID_NEDENI,
  denemeAraligiMs,
  type HatServisi,
  type HatTuru,
  type MumKaynagi,
} from '../../src/features/sk-train/mum.service'
import { PERP_REST, perpIslemMumKaynagi, perpTakerPayi, takerPayiSatiri, type PerpKaynagi } from '../../src/features/sk-train/perp.kaynak'
import { TurServisi, type KayitliKalip, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'

const KOK = path.join(__dirname, '../..')
const IV = 15 * 60_000
type AtrVektoru = { mumlar: Array<[number, string, string, string, string, number]> }
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/atr.json'), 'utf-8')) as AtrVektoru
const MUMLAR: Mum[] = VEKTOR.mumlar.map(([openTime, o, h, l, c, closeTime]) => ({ openTime, open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: 0, closeTime }))
const C = (i: number) => MUMLAR[i]!

/** Kaynak çağrı defteri: hangi kaynağın sorulduğu (`etiket:sembol:aralik:bas`). */
function kayitliKaynak(etiket: string, defter: string[], veri: () => Mum[] | null = () => MUMLAR): MumKaynagi {
  return {
    getir: async (sembol, aralik, bas, limit) => {
      defter.push(`${etiket}:${sembol}:${aralik}:${bas}`)
      const v = veri()
      return v === null ? null : v.filter((m) => m.openTime >= bas).slice(0, limit)
    },
  }
}

// ─── A · kaynak ─────────────────────────────────────────────────────────────

describe('A · perp son-işlem mumu + taker payı (d1 E1 · K3)', () => {
  afterEach(() => jest.restoreAllMocks())

  it('mum kaynağı `fapi/v1/klines` (markPriceKlines DEĞİL), satır klines biçimiyle ayrışır', async () => {
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: [[1790967420000, '84140.3', '84253.3', '84137.7', '84207.8', '123.4', 1790967479999, '0', 60, '61.7', '0', '0']] })
    expect(await perpIslemMumKaynagi().getir('BTCUSDT', '1m', 1790967420000, 1)).toEqual([
      { openTime: 1790967420000, open: 84140.3, high: 84253.3, low: 84137.7, close: 84207.8, volume: 123.4, closeTime: 1790967479999 },
    ])
    expect(get.mock.calls.map((c) => [c[0], (c[1] as { params?: unknown }).params])).toEqual([[`${PERP_REST}/klines`, { symbol: 'BTCUSDT', interval: '1m', startTime: 1790967420000, limit: 1 }]])
  })

  it('taker payı = [9] ÷ [5]; açılış uyuşmazlığı · v = 0 · V > v · kısa satır → null; uç `klines?limit=1&startTime=açılış`', async () => {
    const satir = (ac: number, v: string, V: string) => [ac, '1', '1', '1', '1', v, ac + IV - 1, '0', 9, V, '0', '0']
    expect(takerPayiSatiri(satir(C(5).openTime, '200', '50'), C(5).openTime)).toEqual({ acilisMs: C(5).openTime, alici: 50, hacim: 200, pay: 0.25 })
    expect(takerPayiSatiri(satir(C(5).openTime, '200', '50'), C(6).openTime)).toBeNull()
    expect(takerPayiSatiri(satir(C(5).openTime, '0', '0'), C(5).openTime)).toBeNull()
    expect(takerPayiSatiri(satir(C(5).openTime, '10', '11'), C(5).openTime)).toBeNull()
    expect(takerPayiSatiri([C(5).openTime, '1', '1', '1', '1', '1', 0], C(5).openTime)).toBeNull()
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: [satir(C(5).openTime, '80', '60')] })
    expect((await perpTakerPayi('ETHUSDT', '15m', C(5).openTime))!.pay).toBe(0.75)
    expect(get.mock.calls.map((c) => [c[0], (c[1] as { params?: unknown }).params])).toEqual([[`${PERP_REST}/klines`, { symbol: 'ETHUSDT', interval: '15m', startTime: C(5).openTime, limit: 1 }]])
    jest.restoreAllMocks()
    jest.spyOn(axios, 'get').mockRejectedValue(new Error('ECONNRESET'))
    expect(await perpTakerPayi('ETHUSDT', '15m', C(5).openTime)).toBeNull()
  })
})

// ─── H · mum hattı ──────────────────────────────────────────────────────────

describe('H · MumHatti: `usdm-perp-islem` genel grup yolunda, kendi kaynağıyla', () => {
  function hat(turlar: HatTuru[], ek: { perpIslem?: MumKaynagi | null } = {}, spotVeri: () => Mum[] | null = () => MUMLAR, islemVeri: () => Mum[] | null = () => MUMLAR) {
    const defter: string[] = []
    const verilen: Array<[string, number[]]> = []
    const voidler: Array<[string, string, Record<string, unknown>]> = []
    const markGirdi: string[] = []
    const servis: HatServisi = {
      acikTurlar: async () => turlar,
      mumlariIsle: async (id, mumlar) => {
        verilen.push([id, mumlar.map((m) => m.openTime)])
      },
      voidEt: async (id, neden, ayrinti) => {
        voidler.push([id, neden, ayrinti])
      },
    }
    const h = new MumHatti(servis, kayitliKaynak('spot', defter, spotVeri), {
      perp: { girdi: async (s) => (markGirdi.push(s), { girdi: [], eksikMs: null, fundingBekliyorMs: null }) },
      ...(ek.perpIslem === null ? {} : { perpIslem: ek.perpIslem ?? kayitliKaynak('perp-islem', defter, islemVeri) }),
    })
    return { h, defter, verilen, voidler, markGirdi }
  }
  const an = (i: number) => new Date(C(i).closeTime + 1 + 5_000) // sınır + 5 sn

  it('aynı sembol/aralıkta spot tur ile P15 turu ayrı grup: P15 perp son-işlem kaynağından, spot spot kaynağından; P08 yolu (mark) hiç', async () => {
    const turlar: HatTuru[] = [
      { id: 'spot', sembol: 'BTCUSDT', aralik: '15m', siradakiMumMs: C(3).openTime },
      { id: 'p15', sembol: 'BTCUSDT', aralik: '15m', siradakiMumMs: C(4).openTime, piyasa: 'usdm-perp-islem' },
    ]
    const x = hat(turlar)
    await x.h.tikle(an(5))
    expect(x.defter.sort()).toEqual([`perp-islem:BTCUSDT:15m:${C(4).openTime}`, `spot:BTCUSDT:15m:${C(3).openTime}`])
    expect(x.verilen.sort()).toEqual([
      ['p15', [C(4).openTime, C(5).openTime]],
      ['spot', [C(3).openTime, C(4).openTime, C(5).openTime]],
    ])
    expect(x.markGirdi).toEqual([])
    expect(PERP_ISLEM_ONEKI).toBe('perp-islem')
  })

  it('perp son-işlem kaynağı yapılandırılmadıysa tur bekler: mum verilmez, VOID yok, spot kaynağa düşmez', async () => {
    const x = hat([{ id: 'p15', sembol: 'BTCUSDT', aralik: '15m', siradakiMumMs: C(4).openTime, piyasa: 'usdm-perp-islem' }], { perpIslem: null })
    for (let i = 0; i < GERI_DOLUM_DENEME + 1; i++) await x.h.tikle(new Date(an(5).getTime() + i * denemeAraligiMs('15m')))
    expect([x.defter, x.verilen, x.voidler, x.markGirdi]).toEqual([[], [], [], []])
  })

  it('perp son-işlem mumu gelmezse GERI_DOLUM_DENEME deneme, sonra VOID «veri yok» (eksik mum ayrıntısıyla)', async () => {
    const x = hat([{ id: 'p15', sembol: 'ETHUSDT', aralik: '15m', siradakiMumMs: C(4).openTime, piyasa: 'usdm-perp-islem' }], {}, () => MUMLAR, () => null)
    for (let i = 0; i < GERI_DOLUM_DENEME; i++) await x.h.tikle(new Date(an(5).getTime() + i * denemeAraligiMs('15m')))
    expect(x.voidler).toEqual([['p15', VOID_NEDENI, { sembol: 'ETHUSDT', aralik: '15m', eksikMumMs: C(4).openTime, deneme: GERI_DOLUM_DENEME }]])
    expect(x.defter.every((d) => d.startsWith('perp-islem:'))).toBe(true)
  })
})

// ─── S · TurServisi (DB) ────────────────────────────────────────────────────

type Ders = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const SABITLER = { FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' }, IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' } }
function ders(id: string, kalip = 'sikisma'): Ders {
  const metin = (dil: 'en' | 'tr') => ({
    baslik: dil === 'en' ? `Test lesson ${id}` : `Deneme dersi ${id}`,
    vaat: dil === 'en' ? 'Perp last-trade test' : 'Perp son işlem denemesi',
    nasilCalisir: dil === 'en' ? ['Each fill pays a 0.1% fee.'] : ['Her dolum %0,1 ücret öder.'],
    sonucCumleleri: { kar: dil === 'en' ? 'The candle closed above.' : 'Mum üstte kapandı.' },
  })
  return {
    id, kavramlar: ['T024'], tur: 'KARAR', kalip, yol: null, durum: 'yayinda', durumTr: 'onayli', icerikSurumu: 1, sabitler: SABITLER,
    metin: { en: metin('en'), tr: metin('tr') }, sorular: [], telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' }, pilotKaynagi: null,
  }
}
function icerikKur(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-p15m-'))
  fs.mkdirSync(path.join(kok, 'dersler'))
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()))
  fs.writeFileSync(path.join(kok, 'index.json'), JSON.stringify({ surum: 1, yollar: [], ustalik: { onKosul: null, dersler: [] } }))
  fs.writeFileSync(path.join(kok, 'dersler', 'x15.json'), JSON.stringify(ders('X15')))
  fs.writeFileSync(path.join(kok, 'dersler', 'x03.json'), JSON.stringify(ders('X03', 'cagri'))) // aynı sembolde spot komşu
  return trainIcerigiOku(kok)
}
const ICERIK = icerikKur()

/** Kalıbın gördüğü canlı ve mumlar (her dal). */
const gordu: Record<string, Array<CanliFiyat | null | boolean>> = {}
const gor = (k: string, v: CanliFiyat | null | boolean) => (gordu[k] ??= []).push(v)
const SEMBOL = 'BTCUSDT'

function p15Ikizi(): KayitliKalip {
  const k: KayitliKalip = {
    id: 'sikisma',
    canliFiyatGerekir: true,
    piyasa: 'usdm-perp-islem',
    kararCanliFiyatGerekir: (k) => (k as Record<string, unknown>).ic !== true,
    seferTanimi: () => ({ baslangicP1x: 0, hedefTur: 5, aralik: '15m', sembol: SEMBOL }),
    canliGorunur: true,
    dogrula: (_s, k) => (k ?? {}) as Record<string, unknown>,
    ac(_s, _k, canli) {
      gor('ac', canli)
      return { durum: 'BEKLIYOR', sembol: SEMBOL, aralik: '15m', dolumlar: [], durumVerisi: { secim: null } }
    },
    ilerlet: (_s, tur) => ({ durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }),
    kararVer(_s, tur, karar, canli) {
      gor((karar as Record<string, unknown>).ic === true ? 'icKarar' : 'karar', canli)
      return { durum: 'ACIK', dolumlar: [], durumVerisi: { ...(tur.durumVerisi as object), son: karar } }
    },
    async kararSonrasi() {
      gor('kararSonrasi', true)
    },
    gorunurDurum(_s, _t, canli) {
      gor('gorunur', canli ?? null)
      return {}
    },
    kopusVoidEdilirMi(_s, _t, _simdi, canliTaze) {
      gor('kopus', canliTaze)
      return false
    },
    async onizleme(b) {
      gor('onizlemeCanli', await b.canli(SEMBOL))
      gor('onizlemePerp', await b.perpCanli!(SEMBOL))
      await b.kapanmisMumlar(SEMBOL, '15m', 3)
      return {}
    },
    async bekleme(b) {
      gor('beklemeCanli', await b.canli(SEMBOL))
      await b.kapanmisMumlar(SEMBOL, '15m', 2)
      return {}
    },
    async istemciTurAc(b) {
      await b.kapanmisMumlar(SEMBOL, '15m', 4)
      return { eylem: 'ac', karar: {} }
    },
  }
  return k
}

/** Spot komşu (piyasa yok): aynı sembol/aralıkta P15 ile memo ve tazelik önbelleğini paylaşmamalı. */
function spotIkizi(): KayitliKalip {
  const k: KayitliKalip = {
    id: 'cagri',
    canliFiyatGerekir: false,
    seferTanimi: () => ({ baslangicP1x: 0, hedefTur: 5, aralik: '15m' }),
    dogrula: (_s, x) => (x ?? {}) as Record<string, unknown>,
    ac: () => ({ durum: 'BEKLIYOR', sembol: SEMBOL, aralik: '15m', dolumlar: [], durumVerisi: {} }),
    ilerlet: (_s, tur) => ({ durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }),
    kopusVoidEdilirMi(_s, _t, _simdi, canliTaze) {
      gor('kopusSpot', canliTaze)
      return false
    },
    async onizleme(b) {
      await b.kapanmisMumlar(SEMBOL, '15m', 3)
      return {}
    },
  }
  return k
}

let simdi = C(20).openTime + 1_000
let spotCanli: CanliFiyat | null = null
let perpIslem: { fiyat: number; zamanMs: number; kimlik: number } | null = null
const perpDefter: string[] = []
const mumDefter: string[] = []
const perp: PerpKaynagi = {
  sonIslem: async () => (perpDefter.push('sonIslem'), perpIslem),
  mark: async () => (perpDefter.push('mark'), null), // mark yok/bayat: P15'i OFFLINE yapmamalı
  markMumlari: kayitliKaynak('mark', mumDefter),
  fundingKayitlari: async () => (perpDefter.push('funding'), null),
}
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async () => spotCanli },
  kaliplar: () => [p15Ikizi(), spotIkizi()],
  icerik: () => ICERIK,
  bildir: async () => undefined,
  pushIptal: async () => undefined,
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  mumlar: kayitliKaynak('spot', mumDefter),
  perp,
  perpIslemMumlari: kayitliKaynak('perp-islem', mumDefter),
  // S-P15-M2: P15 canlısı ortak bellekli `ticker/price` okuması (`p15.perp.ts`); burada aynı «son işlem» defteri.
  perpIslemFiyati: async () => (perpDefter.push('sonIslem'), perpIslem ? { fiyat: perpIslem.fiyat, zamanMs: perpIslem.zamanMs } : null),
})
const svc = new TurServisi(ortam())
const UID = 'sk_train_p15m_oyuncu_01'

function canlilar(o: { perp: 'taze' | 'bayat' | 'yok'; spot: 'taze' | 'bayat' }) {
  const yas = (d: string) => (d === 'taze' ? 1_000 : TAZE_MS + 5_000)
  perpIslem = o.perp === 'yok' ? null : { fiyat: 84_224.2, zamanMs: simdi - yas(o.perp), kimlik: 3473920107 }
  spotCanli = { sembol: SEMBOL, fiyat: 99_999, zamanMs: simdi - yas(o.spot) }
}
const PERP_CANLI = () => ({ sembol: SEMBOL, fiyat: 84_224.2, zamanMs: simdi - 1_000, kaynak: `perp-son-islem-t:${simdi - 1_000}` }) // S-P15-M2: kaynak = son işlem zamanı (ticker/price `time`)

async function hata(f: () => Promise<unknown>): Promise<{ kod?: string; http?: number }> {
  try {
    await f()
  } catch (e) {
    return e as { kod?: string; http?: number }
  }
  throw new Error('hata bekleniyordu')
}

describe('S · TurServisi: `usdm-perp-islem` dalları (mark yok, spot yok)', () => {
  beforeAll(async () => {
    await resetDatabase()
    await prisma.user.create({
      data: { id: UID, username: 'trp15m_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    })
  }, 60_000)
  afterAll(async () => {
    await prisma.$disconnect()
  })
  beforeEach(async () => {
    await prisma.skTrainDolum.deleteMany({})
    await prisma.skTrainTur.deleteMany({})
    await prisma.skTrainSefer.deleteMany({})
    for (const k of Object.keys(gordu)) delete gordu[k]
    perpDefter.length = 0
    mumDefter.length = 0
    simdi = C(20).openTime + 1_000
    canlilar({ perp: 'taze', spot: 'taze' })
  })

  const markYok = () => expect([perpDefter.filter((x) => x !== 'sonIslem'), mumDefter.filter((x) => !x.startsWith('perp-islem:'))]).toEqual([[], []])

  it(':1045 sefer açma tazeliği perp son işlemden: perp bayat + spot taze → 409; perp taze + mark yok → açılır', async () => {
    canlilar({ perp: 'bayat', spot: 'taze' })
    expect(await hata(() => svc.seferAc(UID, 'X15', 'en'))).toMatchObject({ kod: 'MARKET_OFFLINE', http: 409 })
    canlilar({ perp: 'taze', spot: 'bayat' })
    const { yeni } = await svc.seferAc(UID, 'X15', 'en')
    expect(yeni).toBe(true)
    markYok()
  })

  it(':1292 sunucu tur açma + :1369 oyuncu kararı canlısı perp son işlem (kaynak `perp-son-islem:<a>`); perp bayatken karar 409, spot taze olsa da', async () => {
    const { sefer } = await svc.seferAc(UID, 'X15', 'en')
    canlilar({ perp: 'taze', spot: 'taze' })
    const { tur } = await svc.turAcSunucu({ seferId: sefer.id, karar: {}, idemKey: 'p15m:1' })
    expect(gordu.ac).toEqual([PERP_CANLI()])
    canlilar({ perp: 'bayat', spot: 'taze' })
    expect(await hata(() => svc.kararVer(UID, tur.id, { karar: { secim: 'GIT' } }))).toMatchObject({ kod: 'MARKET_OFFLINE', http: 409 })
    canlilar({ perp: 'taze', spot: 'bayat' })
    await svc.kararVer(UID, tur.id, { karar: { secim: 'GIT' } })
    expect(gordu.karar).toEqual([PERP_CANLI()])
    expect(gordu.kararSonrasi).toEqual([true])
    markYok()
  })

  it('kararVerSunucu: iç karar oyuncusuz (oyuncuKarari false, kararSonrasi yok); bayat perp canlı 409 değil → null; taze perp verilir (spot değil)', async () => {
    const { sefer } = await svc.seferAc(UID, 'X15', 'en')
    const { tur } = await svc.turAcSunucu({ seferId: sefer.id, karar: {}, idemKey: 'p15m:2' })
    canlilar({ perp: 'bayat', spot: 'taze' })
    await svc.kararVerSunucu(tur.id, { ic: true })
    canlilar({ perp: 'taze', spot: 'taze' })
    await svc.kararVerSunucu(tur.id, { ic: true })
    expect(gordu.icKarar).toEqual([null, PERP_CANLI()])
    expect(gordu.kararSonrasi).toBeUndefined()
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })
    expect([t.oyuncuKarari, t.kararAni]).toEqual([false, null])
    markYok()
  })

  it(':1079 önizleme + :956 bekleme + :980 görünür durum: mumlar perp son-işlem kaynağından, canlı perp son işlem; mark/spot hiç', async () => {
    const { sefer } = await svc.seferAc(UID, 'X15', 'en')
    await svc.turAcSunucu({ seferId: sefer.id, karar: {}, idemKey: 'p15m:3' })
    simdi += IV // yeni mum sınırı: açılıştaki okumalar önizleme memosunda kalmasın (528-d1 memo doğru davranış)
    canlilar({ perp: 'taze', spot: 'taze' })
    perpDefter.length = 0
    mumDefter.length = 0
    for (const k of Object.keys(gordu)) delete gordu[k] // sefer açılışının bekleme okuması sayılmaz
    await svc.onizleme(UID, sefer.id, {})
    await svc.sefer(UID, sefer.id)
    expect([gordu.onizlemeCanli, gordu.onizlemePerp, gordu.beklemeCanli]).toEqual([[PERP_CANLI()], [PERP_CANLI()], [PERP_CANLI()]])
    expect(gordu.gorunur).toContainEqual(PERP_CANLI())
    expect(mumDefter).toHaveLength(2) // önizleme (3 mum) + bekleme (2 mum), ikisi de perp son-işlem
    markYok()
  })

  it(':1245/:1250 istemci bağlamı mumları perp son-işlem kaynağından', async () => {
    const { sefer } = await svc.seferAc(UID, 'X15', 'en')
    mumDefter.length = 0
    await svc.turAc(UID, sefer.id, { kalip: 'sikisma', karar: {} })
    expect(mumDefter).toHaveLength(1)
    expect(mumDefter[0]).toMatch(/^perp-islem:BTCUSDT:15m:/)
    markYok()
  })

  it(':1640 kopusTara tazeliği perp son işlemden (spot taze + perp bayat → false; tersi → true); :1499 hat turu piyasayı taşır', async () => {
    const { sefer } = await svc.seferAc(UID, 'X15', 'en')
    await svc.turAcSunucu({ seferId: sefer.id, karar: {}, idemKey: 'p15m:4' })
    canlilar({ perp: 'bayat', spot: 'taze' })
    await svc.kopusTara(new Date(simdi))
    canlilar({ perp: 'taze', spot: 'bayat' })
    await svc.kopusTara(new Date(simdi))
    expect(gordu.kopus).toEqual([false, true])
    expect((await svc.acikTurlar()).map((t) => t.piyasa)).toEqual(['usdm-perp-islem'])
    markYok()
  })

  it('aynı sembol/aralık/n, aynı mum sınırı: P15 ve spot komşu önizleme memosunu PAYLAŞMAZ (anahtar piyasayı taşır)', async () => {
    const p15 = (await svc.seferAc(UID, 'X15', 'en')).sefer
    const spot = (await svc.seferAc(UID, 'X03', 'en')).sefer
    simdi += IV
    canlilar({ perp: 'taze', spot: 'taze' })
    mumDefter.length = 0
    await svc.onizleme(UID, p15.id, {})
    await svc.onizleme(UID, spot.id, {})
    expect(mumDefter.map((x) => x.split(':')[0]).sort()).toEqual(['perp-islem', 'spot'])
  })

  it('kopusTara tazelik önbelleği piyasaya göre: aynı sembolde spot taze + perp bayat → spot komşu true, P15 false', async () => {
    const p15 = (await svc.seferAc(UID, 'X15', 'en')).sefer
    const spot = (await svc.seferAc(UID, 'X03', 'en')).sefer
    await svc.turAcSunucu({ seferId: spot.id, karar: {}, idemKey: 'p15m:5s' })
    await svc.turAcSunucu({ seferId: p15.id, karar: {}, idemKey: 'p15m:5p' })
    canlilar({ perp: 'bayat', spot: 'taze' })
    await svc.kopusTara(new Date(simdi))
    expect([gordu.kopusSpot, gordu.kopus]).toEqual([[true], [false]])
  })
})
