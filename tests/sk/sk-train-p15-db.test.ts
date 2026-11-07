/**
 * TRAIN · S-P15-2 — P15 (`sikisma`) uçtan uca (DB): ürün kalıbı + kayıt eki (sahte akış/taker okuyucusu) + P15 sunucu işi.
 * P15-PLAN-2026-11-06 §3 kabul S-P15-2 (b) (c) (g) (k).
 *
 *  · sunucu işi perp son-işlem aralığından kırılımı izler (ilk gözlem silahlandırır), çağrıyı açar, P15 push'u gider;
 *    akış okuyucusu kopukken de çağrı açılır (akış yokluğu kırılımı durdurmaz — kabul g).
 *  · oyuncu: istemci tur açma 400; `akis` taşıyan gövde 400; TERS seçimi ters yön dolumu; seçimle aynı istekte
 *    rozet [kırılım mumu, seçim anı] penceresinden donar.
 *  · seçimsiz: karar penceresi bitince sunucu işi rozeti `kararVerSunucu` ile BİR KEZ yazar — perp canlı bayatken de
 *    (OFFLINE'a takılmaz, oyuncu kararı sayılmaz); akış okunamazsa `part`.
 *
 * Mumlar `vektorler/atr.json` (gerçek Binance 15m kaydı).
 */
import fs from 'fs'
import os from 'os'
import path from 'path'

import prisma from '../../src/core/config/db'
import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import type { CanliFiyat, DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { cagriAraligi } from '../../src/features/sk-train/kalip/cagri'
import { akisRozeti, sikismaKalibi, type SikismaDurumu } from '../../src/features/sk-train/kalip/sikisma'
import { sikismaEkiKur } from '../../src/features/sk-train/kalip.kayit'
import type { MumKaynagi } from '../../src/features/sk-train/mum.service'
import { p15NobetBelleginiSil, type P15Okuyuculari } from '../../src/features/sk-train/p15.okuma'
import type { PerpKaynagi } from '../../src/features/sk-train/perp.kaynak'
import type { TrainSinyalBildirici, TrainTurOlayiBildirimi } from '../../src/features/sk-train/sinyal.service'
import { TrainSunucuIsleri } from '../../src/features/sk-train/sunucu.isleri'
import { TurServisi, motorOku, type KayitliKalip, type TurOrtami } from '../../src/features/sk-train/tur.service'
import type { AkisOkumasi } from '../../src/features/sk-train/zorunlu-akis.okuyucu'
import { resetDatabase } from '../utils/resetDatabase'

const KOK = path.join(__dirname, '../..')
const IV = 15 * 60_000
type AtrVektoru = { mumlar: Array<[number, string, string, string, string, number]> }
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/atr.json'), 'utf-8')) as AtrVektoru
const MUMLAR: Mum[] = VEKTOR.mumlar.map(([openTime, o, h, l, c, closeTime]) => ({ openTime, open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: 1, closeTime }))
const KIRILIM = MUMLAR[20]!

const iz = (deger: unknown, kaynakIzi = 'EKEHBYKZ') => ({ deger, kaynakIzi })
const SABITLER = {
  FEE: iz(0.001, 'UCT88WB1'), IV: iz('15m', 'MAVJMJWV'), N: iz(20), M: iz(5), CALL_S: iz(60), ROUND: iz(5), SIZE: iz(1000), SYMS: iz('BTCUSDT,ETHUSDT,SOLUSDT'),
}
const ARALIK = cagriAraligi(SABITLER as unknown as DersSabitleri, MUMLAR.slice(0, 20))!

function icerikKur(): TrainIcerigi {
  const metin = (dil: 'en' | 'tr') => ({
    baslik: dil === 'en' ? 'Test lesson X15' : 'Deneme dersi X15',
    vaat: dil === 'en' ? 'Perp break test' : 'Perp kırılım denemesi',
    nasilCalisir: dil === 'en' ? ['Each fill pays a 0.1% fee.'] : ['Her dolum %0,1 ücret öder.'],
    sonucCumleleri: { tuttu: dil === 'en' ? 'Held.' : 'Tuttu.' },
  })
  const ders = {
    id: 'X15', kavramlar: ['T024'], tur: 'KARAR', kalip: 'sikisma', yol: null, durum: 'yayinda', durumTr: 'onayli', icerikSurumu: 1, sabitler: SABITLER,
    metin: { en: metin('en'), tr: metin('tr') }, sorular: [], telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' }, pilotKaynagi: null,
  }
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-p15db-'))
  fs.mkdirSync(path.join(kok, 'dersler'))
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()))
  fs.writeFileSync(path.join(kok, 'index.json'), JSON.stringify({ surum: 1, yollar: [], ustalik: { onKosul: null, dersler: [] } }))
  fs.writeFileSync(path.join(kok, 'dersler', 'x15.json'), JSON.stringify(ders))
  return trainIcerigiOku(kok)
}
const ICERIK = icerikKur()

let simdi = KIRILIM.openTime + 10_000 // önceki mum MUM_GECIKME_MS (5 sn) sonra hazır
/** Perp son işlem (BTCUSDT); ETH/SOL hep yok (izlenmez). null = kopuk. */
let perpFiyat: number | null = null
let perpYasMs = 1_000
const kaynak = (): MumKaynagi => ({ getir: async (_s, _a, bas, limit) => MUMLAR.filter((m) => m.openTime >= bas).slice(0, limit) })
const spotSoruldu: string[] = []
const perp: PerpKaynagi = {
  sonIslem: async (s: string) => (s === 'BTCUSDT' && perpFiyat !== null ? { fiyat: perpFiyat, zamanMs: simdi - perpYasMs, kimlik: 7 } : null),
  mark: async () => null,
  markMumlari: { getir: async () => null },
  fundingKayitlari: async () => null,
} as unknown as PerpKaynagi

let akisDavranisi: 'on' | 'hata' = 'on'
const okunan: string[] = []
const OKUMA: AkisOkumasi = { sikisan$: 9000, karsi$: 1000, nSikisan: 3, nKarsi: 1, kismi: false, kapsamBas: KIRILIM.openTime - IV, altSinir: true }
const okuyucu: P15Okuyuculari = {
  akisOku: async (s, yon, from, to) => {
    okunan.push(`${s}:${yon}:${from}:${to}`)
    if (akisDavranisi === 'hata') throw new Error('redis kopuk')
    return OKUMA
  },
  takerPayi: async (_s, _a, ac) => ({ acilisMs: ac, alici: 55, hacim: 100, pay: 0.55 }),
  sonEmirler: async () => [],
  kapsamOku: async () => ({ kismi: false, kapsamBas: KIRILIM.openTime - IV }),
}
const kalip: KayitliKalip = { ...sikismaKalibi, ...sikismaEkiKur(okuyucu) } as KayitliKalip

const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async (s) => (spotSoruldu.push(s), null) },
  kaliplar: () => [kalip],
  icerik: () => ICERIK,
  bildir: async () => undefined,
  pushIptal: async () => undefined,
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  mumlar: { getir: async () => (spotSoruldu.push('mum'), null) },
  perp,
  perpIslemMumlari: kaynak(),
  perpIslemFiyati: async (s: string) => (s === 'BTCUSDT' && perpFiyat !== null ? { fiyat: perpFiyat, zamanMs: simdi - perpYasMs } : null),
})
const svc = new TurServisi(ortam())
const bildirimler: TrainTurOlayiBildirimi[] = []
const bildirici: TrainSinyalBildirici = { sinyalPenceresiAcildi: async () => undefined, turOlayiAcildi: async (b) => void bildirimler.push(b) } as TrainSinyalBildirici
const isler = new TrainSunucuIsleri({
  db: prisma, servis: svc, icerik: () => ICERIK, mumlar: { getir: async () => (spotSoruldu.push('isMum'), null) }, canli: { son: async () => null } as never,
  tazeMs: TAZE_MS, bildirici, p15Okuyuculari: okuyucu,
  perpIslem: { mumlar: kaynak(), canli: async (s) => (s === 'BTCUSDT' && perpFiyat !== null ? { sembol: s, fiyat: perpFiyat, zamanMs: simdi - perpYasMs, kaynak: 'perp-son-islem:7' } : null) },
})
const UID = 'sk_train_p15db_oyuncu_01'

async function hata(f: () => Promise<unknown>): Promise<{ kod?: string; http?: number }> {
  try {
    await f()
  } catch (e) {
    return e as { kod?: string; http?: number }
  }
  throw new Error('hata bekleniyordu')
}
const dv = async (turId: string) => motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as SikismaDurumu

/** Sefer + iki tik (ilk gözlem aralık içi silahlandırır, ikincisi yukarı kırılım) → açılan çağrı. */
async function cagriAc(): Promise<{ seferId: string; turId: string }> {
  perpFiyat = (ARALIK.ust + ARALIK.alt) / 2
  const { sefer } = await svc.seferAc(UID, 'X15', 'en')
  expect((await isler.tikle(new Date(simdi))).p15).toBe(0)
  simdi += 2_000
  perpFiyat = ARALIK.ust + 50
  expect((await isler.tikle(new Date(simdi))).p15).toBe(1)
  const t = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id, kalip: 'sikisma' } })
  return { seferId: sefer.id, turId: t.id }
}

describe('D · P15 uçtan uca (DB)', () => {
  beforeAll(async () => {
    await resetDatabase()
    await prisma.user.create({
      data: { id: UID, username: 'trp15db_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    })
  }, 60_000)
  afterAll(async () => {
    await prisma.$disconnect()
  })
  beforeEach(async () => {
    await prisma.skTrainDolum.deleteMany({})
    await prisma.skTrainTur.deleteMany({})
    await prisma.skTrainSefer.deleteMany({})
    simdi = KIRILIM.openTime + 10_000 // önceki mum MUM_GECIKME_MS (5 sn) sonra hazır
    perpYasMs = 1_000
    akisDavranisi = 'on'
    okunan.length = 0
    bildirimler.length = 0
    spotSoruldu.length = 0
    p15NobetBelleginiSil()
  })

  it('sunucu işi çağrıyı açar + P15 push; istemci tur açma 400; `akis` gövdesi 400; TERS ters yön dolumu; rozet seçimde [kırılım mumu, seçim anı] penceresinden donar; spot hiç sorulmaz', async () => {
    const { seferId, turId } = await cagriAc()
    expect(bildirimler.map((b) => [b.tur, b.yon, b.sembol])).toEqual([['sikisma', 'LONG', 'BTCUSDT']])
    expect(await dv(turId)).toMatchObject({ sembol: 'BTCUSDT', yon: 1, kirilimMumMs: KIRILIM.openTime, secim: null, akis: null })
    expect(await hata(() => svc.turAc(UID, seferId, { karar: {} }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(await hata(() => svc.kararVer(UID, turId, { karar: { secim: 'GIT', akis: akisRozeti(OKUMA) } }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(await hata(() => svc.kararVer(UID, turId, { karar: { akis: akisRozeti(OKUMA), takerPayi: 0.5 } }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    simdi += 3_000
    const secimAni = simdi
    const t = await svc.kararVer(UID, turId, { karar: { secim: 'TERS' } })
    expect([t.durum, t.dolumlar.map((d) => d.yon)]).toEqual(['ACIK', ['SELL']])
    expect(Number(t.dolumlar[0]!.fiyat)).toBeCloseTo(ARALIK.ust + 50, 6)
    expect(okunan).toEqual([`BTCUSDT:1:${KIRILIM.openTime}:${secimAni}`])
    expect(t.gorunurDurum).toMatchObject({ secim: 'TERS', akis: akisRozeti(OKUMA), takerPayi: 0.55 })
    // ikinci iç karar (seçimsiz yol) rozeti değiştirmez; sunucu işi zaten yazılmışa dokunmaz
    simdi = (await dv(turId)).sonKararMs + 1
    expect((await isler.tikle(new Date(simdi))).p15Akis).toBe(0)
    await svc.kararVerSunucu(turId, { akis: akisRozeti(null), takerPayi: null })
    expect((await dv(turId)).akis).toEqual(akisRozeti(OKUMA))
    expect(spotSoruldu.filter((x) => x !== 'BTCUSDT' && x !== 'ETHUSDT' && x !== 'SOLUSDT')).toEqual([])
  })

  it('seçimsiz: karar penceresi bitince sunucu işi rozeti BİR KEZ yazar — perp bayatken de (OFFLINE değil, oyuncu kararı değil); akış okunamazsa part; akış kopukken de çağrı açılmıştı', async () => {
    akisDavranisi = 'hata'
    const { turId } = await cagriAc() // akış kopuk: kırılım yine çağrı açar (kabul g)
    const son = (await dv(turId)).sonKararMs
    simdi = son - 1
    expect((await isler.tikle(new Date(simdi))).p15Akis).toBe(0) // pencere açıkken yazılmaz
    simdi = son + 5_000
    perpYasMs = TAZE_MS + 60_000 // perp bayat
    expect((await isler.tikle(new Date(simdi))).p15Akis).toBe(1)
    const d = await dv(turId)
    expect([d.secim, d.akis, d.takerPayi]).toEqual([null, akisRozeti(null), 0.55])
    expect(okunan[okunan.length - 1]).toBe(`BTCUSDT:1:${KIRILIM.openTime}:${son}`)
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })
    expect([t.oyuncuKarari, t.kararAni, t.durum]).toEqual([false, null, 'BEKLIYOR'])
    expect((await isler.tikle(new Date(simdi + 1_000))).p15Akis).toBe(0) // bir kez
  })

  it('X28 · ortak defter başlığı sözleşmesi (SeferDto): GEÇ turu KAPANDI — tur netP1x 0 (bakiye katkısı) ama `sonuc.islem` false + `sonuc.netP1x` null → başlık «—»; GİT sonrası VOID — `ucretP1x` = girişte ödenen ücret, netP1x null, `sonuc.void` sebep', async () => {
    const a = await cagriAc()
    simdi += 3_000
    await svc.kararVer(UID, a.turId, { karar: { secim: 'GEC' } })
    simdi = MUMLAR[25]!.closeTime + 10_000
    await svc.mumlariIsle(a.turId, MUMLAR.slice(20, 26), new Date(simdi))
    const gec = (await svc.sefer(UID, a.seferId)).turlar.find((t) => t.id === a.turId)!
    expect([gec.durum, gec.netP1x, gec.ucretP1x, gec.sonuc?.islem, gec.sonuc?.netP1x, gec.sonuc?.secim, gec.sonuc?.sayilir]).toEqual(['KAPANDI', 0, 0, false, null, 'GEC', true])

    await prisma.skTrainDolum.deleteMany({})
    await prisma.skTrainTur.deleteMany({})
    await prisma.skTrainSefer.deleteMany({})
    simdi = KIRILIM.openTime + 10_000
    p15NobetBelleginiSil()
    const b = await cagriAc()
    simdi += 3_000
    const acik = await svc.kararVer(UID, b.turId, { karar: { secim: 'GIT' } })
    const girisUcreti = Number(acik.dolumlar[0]!.ucretP1x)
    expect(girisUcreti).toBeGreaterThan(0)
    simdi = MUMLAR[23]!.closeTime + 10_000
    await svc.mumlariIsle(b.turId, [KIRILIM, MUMLAR[21]!, MUMLAR[23]!], new Date(simdi)) // 22. mum delik → VOID nodata
    const sefer = await svc.sefer(UID, b.seferId)
    const v = sefer.turlar.find((t) => t.id === b.turId)!
    expect([v.durum, v.netP1x, v.ucretP1x, v.sonuc?.void]).toEqual(['VOID', null, girisUcreti, 'nodata'])
    expect(v.dolumlar.map((d) => d.yon)).toEqual(['BUY'])
    expect((sefer.araKarne as { void: unknown }).void).toEqual({ n: 1, ucretP1x: girisUcreti })
  })

  it('oyuncunun seçimi perp bayatken 409 (tazelik kalıptan önce); taze perp ile kabul', async () => {
    const { turId } = await cagriAc()
    perpYasMs = TAZE_MS + 60_000
    expect(await hata(() => svc.kararVer(UID, turId, { karar: { secim: 'GEC' } }))).toMatchObject({ kod: 'MARKET_OFFLINE', http: 409 })
    perpYasMs = 1_000
    expect((await svc.kararVer(UID, turId, { karar: { secim: 'GEC' } })).dolumlar).toEqual([])
  })
})
