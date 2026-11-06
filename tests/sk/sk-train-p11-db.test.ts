/**
 * SK TRAIN · P11 «Fees inside R» — DB uçtan uca · S-P11-2 (2026-11-06)
 * `P11-PLAN-2026-11-06.md` §3 «Tur açma kapılarının sırası» (d1 E2 + d2 Koşul 1) · kabul (c) kapılar · (d) ATR seçili mumdan ·
 * (d2) izleme aralığı '1s' · (d3) görünür plan · (e) önizleme okuma sayısı · (k) VOID sayılmaz.
 * Mumlar gerçek: 15m = P01 vektörünün 845 kapanmış 15m mumu; servis ATR için `ATR_GECMISI` (500) BİTİŞİK kapanmış mum ister
 * (`sonKapanmisMumlar`). Vektörlerde 500 bitişik gerçek 1m mum YOK (ölçüldü) → 1m dalı burada dürüst 409 MARKET_OFFLINE ile
 * sınanır (istenen aralık '1m'); 1m turda ATR'nin 1m Wilder'dan geldiği saf testte (`sk-train-kalip-p11` (d)) gerçek 1m mumla kanıtlı.
 */
import fs from 'fs'
import path from 'path'

import prisma from '../../src/core/config/db'
import redisClient from '../../src/core/config/redis'
import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import { trainIcerigiOku, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { kapanmisAtr } from '../../src/features/sk-train/kalip/tp-sl-tur'
import { MUM_GECIKME_MS, type MumKaynagi } from '../../src/features/sk-train/mum.service'
import { P11OnizlemeDtoSemasi, TpSlGorunurDurumSemasi } from '../../src/features/sk-train/train.schema'
import { TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p11.json'), 'utf8'))
const P01V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p01.json'), 'utf8'))
type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
const M15: Mum[] = (P01V.atrMumlari.mumlar as Satir[]).map(mum)
/** Son 15m mumu «hazır» (+ `MUM_GECIKME_MS`) olduktan sonra: servisin 500'lük penceresi dizinin son 500'ü. */
const DONEM = M15[M15.length - 1]!.closeTime + 1 + MUM_GECIKME_MS + 1_000
const FIYAT = M15[M15.length - 1]!.close
/** Kaynağın istendiği aralıklar (sıra). */
const istenen: string[] = []

const ICERIK = trainIcerigiOku()
/** Sefer yalnız `yayinda` derste açılır (`hazirlik`); P11 bugün `denetimli` (S-P11-3 yayına alır) → testte yayında kopyası. */
const YAYIN: TrainIcerigi = { ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P11' ? { ...d, durum: 'yayinda' } : d])) as TrainIcerigi['dersler'] }

const UID = 'sk_train_p11_oyuncu_01'
let simdi = 0
let canli: CanliFiyat | null = null
let okuma = 0
const kaynak: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    okuma += 1
    istenen.push(aralik)
    const m = sembol === 'BTCUSDT' && aralik === '15m' ? M15 : []
    return m.filter((x) => x.openTime >= bas && x.closeTime < simdi).slice(0, limit)
  },
}
function kur() {
  const ortam: TurOrtami = {
    db: prisma,
    saat: () => simdi,
    tazeMs: TAZE_MS,
    canli: { son: async (s) => (canli && canli.sembol === s ? canli : null) },
    kaliplar: trainKalipKaydi,
    icerik: () => YAYIN,
    bildir: async () => undefined,
    pushIptal: async () => undefined,
    yayinla: async () => undefined,
    kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
    islemKaydi: { getir: async () => null },
    mumlar: kaynak,
    uyu: async (ms) => void (simdi += ms),
    rastgele: () => 0.5,
  }
  return new TurServisi(ortam)
}
const donem = (ms: number, fiyat: number) => {
  simdi = ms
  canli = { sembol: 'BTCUSDT', fiyat, zamanMs: ms - 500 }
}
const ac = (svc: TurServisi, seferId: string, karar: unknown, anahtar?: string, kalip = 'tp-sl-tur') => svc.turAc(UID, seferId, { kalip, karar }, anahtar)
async function hata(f: () => Promise<unknown>): Promise<Herhangi> {
  try {
    await f()
  } catch (h) {
    return h
  }
  throw new Error('hata bekleniyordu')
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect()
}, 60_000)
afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close()
  await prisma.$disconnect()
})
beforeEach(async () => {
  await resetDatabase()
  await prisma.user.create({
    data: { id: UID, username: 'trp11_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  })
  okuma = 0
  istenen.length = 0
  donem(DONEM, FIYAT)
}, 60_000)

describe('P11 · DB · tur açma kapıları (§3 sırası; her kapı öncekiler geçerken tek başına)', () => {
  it('1 dış gövde 400 → 2 sefer yok 404 → 3 aynı anahtar önceki tur (kalıp kapılarından önce) → 3b kalıp yanlış 400 → 4 açık tur 400', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P11', 'en')
    expect(await hata(() => svc.turAc(UID, sefer.id, { kalip: 5 }))).toMatchObject({ kod: 'INVALID_DECISION', message: 'Invalid round body' })
    expect(await hata(() => ac(svc, 'yok', { iv: '1m', slAtr: 1 }))).toMatchObject({ statusCode: 404, code: 'CAMPAIGN_NOT_FOUND' })
    const a = await ac(svc, sefer.id, { iv: '15m', slAtr: 1 }, 'k-a')
    expect([a.yeni, a.tur.durum]).toEqual([true, 'ACIK'])
    // 3: aynı anahtar → önceki tur, gövde bozuk olsa da (kalıp kapılarına gitmez)
    expect(await ac(svc, sefer.id, { iv: '15m', slAtr: 1, tpAtr: 9 }, 'k-a')).toMatchObject({ yeni: false, tur: { id: a.tur.id } })
    expect(await hata(() => ac(svc, sefer.id, { iv: '15m', slAtr: 1 }, 'k-b', 'ikili'))).toMatchObject({ kod: 'INVALID_DECISION', message: 'Wrong round kind for this lesson' })
    // 4: açık tur → 400 (552 ortak kapısı, mum okunmadan); tur kapanınca kabul
    const once = okuma
    expect(await hata(() => ac(svc, sefer.id, { iv: '15m', slAtr: 2 }, 'k-b'))).toMatchObject({ kod: 'INVALID_DECISION', message: 'A round is already open' })
    expect(okuma).toBe(once)
    await prisma.skTrainTur.update({ where: { id: a.tur.id }, data: { durum: 'KAPANDI', kapandi: new Date(simdi) } })
    expect((await ac(svc, sefer.id, { iv: '15m', slAtr: 0.5 }, 'k-b')).yeni).toBe(true)
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(2)
  }, 60_000)

  it('3a sefer ACIK değil → 409 CAMPAIGN_CLOSED (tpAtr\'li gövde de: 400 değil)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P11', 'en')
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'BITTI' } })
    expect(await hata(() => ac(svc, sefer.id, { iv: '1m', slAtr: 1, tpAtr: 2 }, 'x'))).toMatchObject({ kod: 'CAMPAIGN_CLOSED' })
  }, 60_000)

  it('5 strict (tpAtr) → 6 LISTE_DISI → 7 IZGARA_DISI → 8 MARKET_OFFLINE (seçili mumun ATR\'si yok · canlı bayat) → 9 yalnız hedef dolu 409', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P11', 'en')
    expect(await hata(() => ac(svc, sefer.id, { iv: '1m', slAtr: 1, tpAtr: 2 }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(await hata(() => ac(svc, sefer.id, { iv: '5m', slAtr: 1 }))).toMatchObject({ ayrinti: { neden: 'LISTE_DISI' } })
    expect(await hata(() => ac(svc, sefer.id, { iv: '1m', slAtr: 0.6 }))).toMatchObject({ ayrinti: { neden: 'IZGARA_DISI' } })
    // seçili mum 1m: 500 bitişik kapanmış 1m mum yok → ATR ölçülemez (istenen aralık 1m, varsayılan 15m değil)
    istenen.length = 0
    expect(await hata(() => ac(svc, sefer.id, { iv: '1m', slAtr: 1 }))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    expect(istenen).toEqual(expect.arrayContaining(['1m']))
    expect(istenen).not.toContain('15m')
    canli = { ...canli!, zamanMs: simdi - TAZE_MS - 1 }
    expect(await hata(() => ac(svc, sefer.id, { iv: '15m', slAtr: 1 }))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    donem(DONEM, FIYAT)
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { bitenTur: 10 } })
    expect(await hata(() => ac(svc, sefer.id, { iv: '15m', slAtr: 1 }))).toMatchObject({ kod: 'CAMPAIGN_CLOSED', ayrinti: { neden: 'hedef-tur' } })
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(0)
  }, 60_000)
})

describe('P11 · DB · tur (d)(d2)(d3) · önizleme (e) · VOID (k)', () => {
  it('15m tur: ATR seçili mumun (15m) Wilder\'ı, aralık "1s" (d2 Y2: kopuş tavanı P01 ile aynı), karar DTO\'su {iv, slAtr}, görünür durum iv + ucretOrani + plan', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P11', 'en')
    const { tur } = await ac(svc, sefer.id, { iv: '15m', slAtr: 2 }, 'g15')
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })
    expect(t.kararJson).toMatchObject({ ders: 'P11', iv: '15m', atrAraligi: '15m', slAtr: 2, tpAtr: 4, atr: kapanmisAtr(M15, simdi, 14)!.atr })
    expect([t.aralik, motorOku(t.sonucJson).durumVerisi]).toEqual(['1s', expect.objectContaining({ ders: 'P11', faz: 'pozisyon' })])
    expect(tur.karar).toEqual({ iv: '15m', slAtr: 2 })
    const g = TpSlGorunurDurumSemasi.parse(tur.gorunurDurum)
    expect([g.ders, g.iv, g.plan !== null, g.ucretOrani! > 0 && g.ucretOrani! < 1]).toEqual(['P11', '15m', true, true])
  }, 60_000)

  it('önizleme: iki mumu tek önizlemede en çok 2 okumayla ister; aynı sınırda 15m memodan (öbür aralığın isteği düşürmez, Q6); okunamayan 1m memoda kalmaz (yeniden denenir); öbür mum yoksa tablo null', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P11', 'en')
    okuma = 0
    const o = P11OnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, { iv: '15m', slAtr: '2' }))
    expect(okuma).toBeLessThanOrEqual(2)
    expect([...new Set(istenen)].sort()).toEqual(['15m', '1m'])
    expect([o.iv, o.slAtr, o.atr!.aralik, o.plan !== null, o.esik !== null, o.ayniUcret]).toEqual(['15m', 2, '15m', true, true, null])
    const once = okuma
    istenen.length = 0
    await svc.onizleme(UID, sefer.id, { iv: '15m', slAtr: '3' })
    expect([okuma - once, istenen]).toEqual([1, ['1m']])
    expect(await hata(() => svc.onizleme(UID, sefer.id, { iv: '1m', tpAtr: '2' }))).toMatchObject({ kod: 'INVALID_DECISION' })
    expect(await hata(() => svc.onizleme(UID, sefer.id, { iv: '5m' }))).toMatchObject({ kod: 'INVALID_DECISION' })
  }, 60_000)

  it('(k) VOID tur sayısına girmez: VOID sonrası sefer ACIK, bitenTur değişmez, sıradaki tur açılır', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P11', 'en')
    const { tur } = await ac(svc, sefer.id, { iv: '15m', slAtr: 1 }, 'v1')
    await svc.voidEt(tur.id, 'market-data-unavailable', {}, new Date(simdi))
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } })
    expect([s.durum, s.bitenTur]).toEqual(['ACIK', 0])
    expect((await ac(svc, sefer.id, { iv: '15m', slAtr: 1 }, 'v2')).yeni).toBe(true)
  }, 60_000)
})
