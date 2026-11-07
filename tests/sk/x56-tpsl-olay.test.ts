/**
 * X56-S · P01 / P11 tur olay cümlesi (2026-11-07, orkestra; 547 iOS bulgusu)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: P01 · P11'de tek tur olayının (TP · SL · VOID) sunucu cümlesi yoktu; P04'te bölge olayı var (`tuttu` …, KARAR 140).
 * Pilot baytı kare 2 `#son2` satırı (P01-T024:655-656 · P11-T130:613-616): «Round {i}: {res} hit · net …» / «Tur {i}: {res}
 * geldi · net …» · VOID «Round {i} void: the missed trades could not be read.» · P11'de «TP geldi ama net eksi» dalı brüt + net.
 * Yer: i18n `train:p01.olay.*` · `train:p11.olay.*` (KARAR 140 emsali; TR onaysız defterde). Yol P04'le aynı rol: sunucu
 * `sonuc`tan kurar (`tpSlKapanisCumlesi`), ekranda `gorunurDurum.olay`, terminal yazımda olay zili; olay zili sonucu söylediyse
 * genel «round closed» zili yazılmaz (`olayTurZiliniKarsilar`). İstemci hesaplamaz (KARAR 61).
 *
 *   S1 dallar: P01 TP/SL/VOID · P11 TP (net ≥ 0) · TP net < 0 → tpVurduEksi (p3 brüt) · SL · VOID; açık tur, SURE, P05 · P12 → null
 *   S2 metin: `cumleMetni` iki dilde katalogdan çözer; sayılar sunucu biçimi (işaretli sanal $)
 *   S3 şema: `olay` zorunlu + null olabilir; görünür durum kurucusu null verir (motor doldurur)
 *   S4 kayıt: `kapanisOlayi` yalnız tp-sl-tur'da; öteki kalıpların kancaları değişmedi (diff 0)
 *   D1 DB · P01 TP: tek zil `kapanis:KAPANDI` (genel `:sonuc` yok), gövde = cümle; sefer DTO'sunda `gorunurDurum.olay`
 *   D2 DB · P11 VOID: tek zil `kapanis:VOID`, genel `:void` yok; açık turda `olay` null
 */
import fs from 'fs'
import path from 'path'

import prisma from '../../src/core/config/db'
import redisClient from '../../src/core/config/redis'
import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import type { TrainBildirimi } from '../../src/features/sk-train/bildirim'
import { trainIcerigiOku, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { aggTradeOrnegi, tpSlKapanisCumlesi } from '../../src/features/sk-train/kalip/tp-sl-tur'
import { MUM_GECIKME_MS, type MumKaynagi } from '../../src/features/sk-train/mum.service'
import { TpSlGorunurDurumSemasi } from '../../src/features/sk-train/train.schema'
import { TurServisi, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { cumleMetni, isaretliSanalDolar } from '../../src/features/sk-train/zil.metni'
import { resetDatabase } from '../utils/resetDatabase'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KAT = (dil: 'en' | 'tr') => JSON.parse(fs.readFileSync(path.join(__dirname, `../../src/content/sk/i18n/${dil}/train.json`), 'utf8')) as Record<string, string>
const EN = KAT('en')
const TR = KAT('tr')

const dv = (ders: string) => ({ ders, faz: 'pozisyon' })
const kapanan = (ders: string, res: string, netP1x: number, brutP1x = netP1x + 100) =>
  ({ sira: 3, durum: 'KAPANDI', netP1x, sonuc: { ders, res, brutP1x }, durumVerisi: dv(ders) })

describe('X56-S · saf', () => {
  it('S1 dallar: P01 · P11 TP/SL/VOID (+ P11 tpVurduEksi); açık tur, SURE, P05 · P12 null', () => {
    const p1 = { tur: 'sayi', deger: 3, ondalik: 0 }
    const para = (deger: number) => ({ tur: 'para', deger, ondalik: 2 })
    expect(tpSlKapanisCumlesi(kapanan('P01', 'TP', 4519))).toEqual({ anahtar: 'train:p01.olay.tpVurdu', degerler: { p1, p2: para(4519) } })
    // P01'de net eksi TP de `tpVurdu` (pilot P01 tek dal: `${r.res} hit · net`)
    expect(tpSlKapanisCumlesi(kapanan('P01', 'TP', -52))!.anahtar).toBe('train:p01.olay.tpVurdu')
    expect(tpSlKapanisCumlesi(kapanan('P01', 'SL', -10_400))).toEqual({ anahtar: 'train:p01.olay.slVurdu', degerler: { p1, p2: para(-10_400) } })
    expect(tpSlKapanisCumlesi({ sira: 3, durum: 'VOID', netP1x: null, sonuc: { void: 'x' }, durumVerisi: dv('P01') })).toEqual({ anahtar: 'train:p01.olay.void', degerler: { p1 } })
    expect(tpSlKapanisCumlesi(kapanan('P11', 'TP', 0))!.anahtar).toBe('train:p11.olay.tpVurdu')
    expect(tpSlKapanisCumlesi(kapanan('P11', 'TP', -5201, 3213))).toEqual({ anahtar: 'train:p11.olay.tpVurduEksi', degerler: { p1, p2: para(-5201), p3: para(3213) } })
    expect(tpSlKapanisCumlesi(kapanan('P11', 'SL', -12_000))!.anahtar).toBe('train:p11.olay.slVurdu')
    expect(tpSlKapanisCumlesi({ sira: 3, durum: 'VOID', netP1x: null, sonuc: null, durumVerisi: dv('P11') })!.anahtar).toBe('train:p11.olay.void')
    for (const t of [
      { sira: 1, durum: 'ACIK', netP1x: null, sonuc: null, durumVerisi: dv('P01') },
      { sira: 1, durum: 'BEKLIYOR', netP1x: null, sonuc: null, durumVerisi: dv('P11') },
      kapanan('P01', 'SURE', 1),
      kapanan('P05', 'TP', 1),
      kapanan('P12', 'SL', -1),
      { sira: 1, durum: 'VOID', netP1x: null, sonuc: null, durumVerisi: dv('P05') },
      { sira: 1, durum: 'VOID', netP1x: null, sonuc: null, durumVerisi: dv('P12') },
      { sira: 1, durum: 'VOID', netP1x: null, sonuc: null, durumVerisi: null },
    ]) expect([t, tpSlKapanisCumlesi(t)]).toEqual([t, null])
  })

  it('S2 metin: iki dilde katalogdan; pilot baytı; para sunucu biçimi', () => {
    expect([EN['p01.olay.tpVurdu'], TR['p01.olay.tpVurdu']]).toEqual(['Round {{p1}}: TP hit · net {{p2}}', 'Tur {{p1}}: TP geldi · net {{p2}}'])
    expect([EN['p11.olay.tpVurduEksi'], TR['p11.olay.tpVurduEksi']]).toEqual(['Round {{p1}}: TP hit · gross {{p3}} · net {{p2}}', 'Tur {{p1}}: TP geldi · brüt {{p3}} · net {{p2}}'])
    expect([EN['p11.olay.void'], TR['p11.olay.void']]).toEqual(['Round {{p1}} void: the missed trades could not be read.', 'Tur {{p1}} geçersiz (VOID): kaçan işlemler okunamadı.'])
    for (const ders of ['p01', 'p11']) {
      for (const a of ['tpVurdu', 'slVurdu', 'void']) expect([ders, a, EN[`${ders}.olay.${a}`] === EN[`p01.olay.${a}`], TR[`${ders}.olay.${a}`] === TR[`p01.olay.${a}`]]).toEqual([ders, a, true, true])
    }
    const c = tpSlKapanisCumlesi(kapanan('P11', 'TP', -5201, 3213))!
    expect(cumleMetni(c, undefined, 'en')).toBe(`Round 3: TP hit · gross ${isaretliSanalDolar(3213, 'en')} · net ${isaretliSanalDolar(-5201, 'en')}`)
    expect(cumleMetni(c, undefined, 'tr')).toBe(`Tur 3: TP geldi · brüt ${isaretliSanalDolar(3213, 'tr')} · net ${isaretliSanalDolar(-5201, 'tr')}`)
    expect(cumleMetni(c, undefined, 'en')).toBe('Round 3: TP hit · gross +$32.13 · net -$52.01')
    const v = tpSlKapanisCumlesi({ sira: 7, durum: 'VOID', netP1x: null, sonuc: null, durumVerisi: dv('P01') })!
    expect([cumleMetni(v, undefined, 'en'), cumleMetni(v, undefined, 'tr')]).toEqual(['Round 7 void: the missed trades could not be read.', 'Tur 7 geçersiz (VOID): kaçan işlemler okunamadı.'])
  })

  it('S3 şema: `olay` zorunlu, null ya da cümle satırı', () => {
    const tp = trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!
    expect(tp.gorunurDurum).toBeDefined()
    const ornek = {
      ders: 'P01', faz: 'pozisyon', sembol: 'BTCUSDT', yon: 'LONG', atr: 10, giris: 100, girisMs: 1, tp: 110, sl: 90, bitisMs: null,
      pencereBitisMs: null, baslangic: null, iz: null, plan: null, canli: null, iv: null, ucretOrani: null, kapatIstegiMs: null, olay: null,
    }
    expect(TpSlGorunurDurumSemasi.safeParse(ornek).success).toBe(true)
    const { olay: _o, ...eksik } = ornek
    expect(TpSlGorunurDurumSemasi.safeParse(eksik).success).toBe(false)
    expect(TpSlGorunurDurumSemasi.safeParse({ ...ornek, olay: tpSlKapanisCumlesi(kapanan('P01', 'TP', 1)) }).success).toBe(true)
  })

  it('S4 kayıt: `kapanisOlayi` yalnız tp-sl-tur; `olayTurZiliniKarsilar` yalnız tp-sl-tur + ikili (öncesi)', () => {
    const k = trainKalipKaydi()
    expect(k.filter((x) => x.kapanisOlayi).map((x) => x.id)).toEqual(['tp-sl-tur'])
    expect(k.filter((x) => x.olayTurZiliniKarsilar).map((x) => x.id).sort()).toEqual(['ikili', 'tp-sl-tur'])
  })
})

// ─── DB ────────────────────────────────────────────────────────────────────

const P01V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p01.json'), 'utf8'))
type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
const M15: Mum[] = (P01V.atrMumlari.mumlar as Satir[]).map(mum)
const DONEM = M15[M15.length - 1]!.closeTime + 1 + MUM_GECIKME_MS + 1_000
const FIYAT = M15[M15.length - 1]!.close
const ICERIK = trainIcerigiOku()
const YAYIN: TrainIcerigi = { ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P11' ? { ...d, durum: 'yayinda' } : d])) as TrainIcerigi['dersler'] }
const UID = 'sk_train_x56_oyuncu_01'
let simdi = 0
let canli: CanliFiyat | null = null
const zil: TrainBildirimi[] = []
const kaynak: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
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
    bildir: async (b) => void zil.push(b),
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
    data: { id: UID, username: 'trx56_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  })
  zil.length = 0
  simdi = DONEM
  canli = { sembol: 'BTCUSDT', fiyat: FIYAT, zamanMs: DONEM - 500 }
}, 60_000)

describe('X56-S · DB', () => {
  it('D1 P01 TP: tek olay zili (genel :sonuc yok), gövde cümle; sefer DTO `gorunurDurum.olay`', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P01', 'en')
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, 'x56-p01')
    const g0 = TpSlGorunurDurumSemasi.parse(tur.gorunurDurum)
    expect([g0.ders, g0.faz, g0.olay]).toEqual(['P01', 'pozisyon', null])
    const T = simdi + 2_000
    simdi = T + 1_000
    await svc.mumlariIsle(tur.id, [aggTradeOrnegi({ a: 1, p: g0.tp! + 1, q: 0.01, T })], new Date(simdi))
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })
    expect(t.durum).toBe('KAPANDI')
    const net = Number(t.netP1x)
    expect(zil.map((z) => z.olay)).toEqual([`tur:${tur.id}:kapanis:KAPANDI`])
    expect(zil[0]!.metin).toEqual({
      en: { baslik: 'Train · P01', govde: `Round 1: TP hit · net ${isaretliSanalDolar(net, 'en')}` },
      tr: { baslik: 'Train · P01', govde: `Tur 1: TP geldi · net ${isaretliSanalDolar(net, 'tr')}` },
    })
    expect(zil[0]!.aksiyon).toBe(false)
    expect(JSON.parse(zil[0]!.veri!.cumle!)).toEqual({ anahtar: 'train:p01.olay.tpVurdu', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'para', deger: net, ondalik: 2 } } })
    const g = TpSlGorunurDurumSemasi.parse((await svc.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum)
    expect(g.olay).toEqual(JSON.parse(zil[0]!.veri!.cumle!))
  }, 60_000)

  it('D2 P11 VOID: tek olay zili (genel :void yok); görünür durum void cümlesi', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P11', 'en')
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { iv: '15m', slAtr: 1 } }, 'x56-p11')
    expect(TpSlGorunurDurumSemasi.parse(tur.gorunurDurum).olay).toBeNull()
    await svc.voidEt(tur.id, 'market-data-unavailable', {}, new Date(simdi))
    expect(zil.map((z) => [z.olay, z.metin.en.govde, z.metin.tr.govde])).toEqual([
      [`tur:${tur.id}:kapanis:VOID`, 'Round 1 void: the missed trades could not be read.', 'Tur 1 geçersiz (VOID): kaçan işlemler okunamadı.'],
    ])
    const g = TpSlGorunurDurumSemasi.parse((await svc.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum)
    expect(g.olay).toEqual({ anahtar: 'train:p11.olay.void', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 } } })
  }, 60_000)
})
