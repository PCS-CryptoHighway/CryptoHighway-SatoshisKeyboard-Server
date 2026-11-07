/**
 * SK TRAIN · P12 «Loss mirror» — YAYIN KAPISI · S-P12-3 (2026-11-07; orkestra 938ef051)
 * `P12-PLAN-2026-11-06.md` dalga S-P12-3 · §3 ders 9 (eski build güvenliği) · KARAR 149/151: `p12.json` `durum: yayinda` çevirmesi
 * `.p12` kipini çizen iOS build App Store'da **ve** I-P12a + I-P12b iniş denetimi geçmeden YAPILMAZ. Bu dilim çevirmez; kapıyı
 * ve çevrilince açılacakları sınar:
 *  Y1 — içerik kapısı: `p12.json` bugün `denetimli` + `durumTr` onaysız; `yayinda` ⇒ `durumTr: onayli` (çevirme tek commit'te ikisi).
 *  Y2 — yayında değilken: ders listesinde YOK, detay/sefer 404 (oyuncuya kapalı; sessiz yarım ders yok).
 *  Y3 — yayında kopyasıyla (çevrilince olacak olan): listede kart «10 × 15M» (`sure`; `mumSecimi` yok) + `sunucuAcar` false · sefer
 *       açılır (N = 10, başlangıç 0) · önizleme · tur `{}` gövdeyle açılır · elle kapatma kararı kabul edilir.
 *       Kart `aynaYeri` 'ilerleme' yalnız P12'de (Server alanı; iOS ders kimliğinden karar vermez, KARAR 61).
 *  Y4 — kart sözleri (S-P12-3, 543 önerisi): `train:kart.aynaYeri` + `.deger` GENEL anahtarlar (P12'ye özel değil); Onay 234 ONAY («›»).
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
import { MUM_GECIKME_MS, type MumKaynagi } from '../../src/features/sk-train/mum.service'
import { P12OnizlemeDtoSemasi, TpSlGorunurDurumSemasi } from '../../src/features/sk-train/train.schema'
import { TurServisi, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'
import { SOZ_374_I18N_ONAYSIZ } from './soz-374.defter'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KOK = path.resolve(__dirname, '../..')
const P01V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p01.json'), 'utf8'))
type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
const M15: Mum[] = (P01V.atrMumlari.mumlar as Satir[]).map(mum)
const DONEM = M15[M15.length - 1]!.closeTime + 1 + MUM_GECIKME_MS + 1_000
const FIYAT = M15[M15.length - 1]!.close

const ICERIK = trainIcerigiOku()
const YAYIN: TrainIcerigi = { ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P12' ? { ...d, durum: 'yayinda' } : d])) as TrainIcerigi['dersler'] }
const UID = 'sk_train_p12_yayin_01'
let simdi = DONEM
let canli: CanliFiyat | null = null
const kaynak: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    const m = sembol === 'BTCUSDT' && aralik === '15m' ? M15 : []
    return m.filter((x) => x.openTime >= bas && x.closeTime < simdi).slice(0, limit)
  },
}
function kur(icerik: TrainIcerigi) {
  const ortam: TurOrtami = {
    db: prisma, saat: () => simdi, tazeMs: TAZE_MS,
    canli: { son: async (s) => (canli && canli.sembol === s ? canli : null) },
    kaliplar: trainKalipKaydi, icerik: () => icerik,
    bildir: async () => undefined, pushIptal: async () => undefined, yayinla: async () => undefined,
    kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
    islemKaydi: { getir: async () => null }, mumlar: kaynak, uyu: async (ms) => void (simdi += ms), rastgele: () => 0.5,
  }
  return new TurServisi(ortam)
}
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
    data: { id: UID, username: 'trp12y_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  })
  simdi = DONEM
  canli = { sembol: 'BTCUSDT', fiyat: FIYAT, zamanMs: DONEM - 500 }
}, 60_000)

describe('Y1 · içerik kapısı (KARAR 149/151 — App Store build P12\'yi tanımadan çevirme yok)', () => {
  it('p12.json bugün `denetimli` + `durumTr` onaysız; çevrilince ikisi birlikte (`yayinda` ⇒ `onayli`)', () => {
    const p12 = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p12.json'), 'utf8'))
    // Bu satır kırmızıya dönerse: çevirme yapılmıştır → kanıt DURUM'da olmalı (I-P12a + I-P12b iniş denetimi · `.p12` kipini çizen
    // build App Store'da · eski build karesi `SKTpSlKipYok`), ardından bu iddia `yayinda` olarak güncellenir (S-P12-3 yayın commit'i).
    expect([p12.durum, p12.durumTr]).toEqual(['denetimli', 'pending'])
    for (const d of trainIcerigiOku().dersler.values()) if (d.durum === 'yayinda') expect([d.id, (d as Herhangi).durumTr]).toEqual([d.id, 'onayli'])
  })
})

describe('Y2 · yayında değilken oyuncuya kapalı', () => {
  it('ders listesinde P12 yok; detay ve sefer 404 LESSON_NOT_FOUND', async () => {
    const svc = kur(ICERIK)
    expect((await svc.dersler(UID, 'en')).map((d) => d.id)).not.toContain('P12')
    expect(await hata(() => svc.ders(UID, 'P12', 'en'))).toMatchObject({ statusCode: 404, code: 'LESSON_NOT_FOUND' })
    expect(await hata(() => svc.seferAc(UID, 'P12', 'en'))).toMatchObject({ statusCode: 404 })
    expect(await prisma.skTrainSefer.count()).toBe(0)
  }, 60_000)
})

describe('Y3 · çevrilince açılanlar (yayında kopyasıyla)', () => {
  it('kart «10 × 15M» (mumSecimi yok, sunucuAcar false) · sefer N = 10 · önizleme · tur {} · ŞİMDİ KAPAT kabul', async () => {
    const svc = kur(YAYIN)
    const kart = (await svc.dersler(UID, 'en')).find((d) => d.id === 'P12')!
    expect(kart).toBeDefined()
    expect([kart.sure, (kart as Herhangi).mumSecimi ?? null, kart.sunucuAcar]).toEqual([{ aralik: '15m', tur: 10 }, null, false])
    // S-P12-3 (orkestra 11-07, KARAR 61): kartın «MIRROR IN · TRAIN · PROGRESS» satırı Server alanından; öteki dersler null
    const kartlar = await svc.dersler(UID, 'en')
    expect(Object.fromEntries(kartlar.map((d) => [d.id, (d as Herhangi).aynaYeri]))).toEqual(Object.fromEntries(kartlar.map((d) => [d.id, d.id === 'P12' ? 'ilerleme' : null])))
    expect((await svc.ders(UID, 'P12', 'en') as Herhangi).aynaYeri).toBe('ilerleme')
    expect((await svc.ders(UID, 'P12', 'tr')).id).toBe('P12')
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    expect([sefer.hedefTur, sefer.baslangicP1x]).toEqual([10, 0])
    expect(P12OnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, {})).plan).not.toBeNull()
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: {} })
    expect([tur.durum, tur.karar, TpSlGorunurDurumSemasi.parse(tur.gorunurDurum).ders]).toEqual(['ACIK', {}, 'P12'])
    simdi += 5_000
    canli = { sembol: 'BTCUSDT', fiyat: FIYAT, zamanMs: simdi - 500 }
    const k = await svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } })
    expect(TpSlGorunurDurumSemasi.parse(k.gorunurDurum).kapatIstegiMs).toBe(simdi)
  }, 60_000)
})

describe('Y4 · kart sözleri (S-P12-3)', () => {
  it('`kartAynaYeri` ders sabitlerinden: ELLE_KAPANIS = 1 → ilerleme; P01 · P11 · P05 null; şema alanı opsiyonel (eski build)', async () => {
    const { kartAynaYeri } = await import('../../src/features/sk-train/kalip.kayit')
    const { DersKartiDtoSemasi } = await import('../../src/features/sk-train/train.schema')
    const ek = trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!
    expect(['P01', 'P05', 'P11', 'P12'].map((id) => kartAynaYeri(ek, ICERIK.dersler.get(id)!.sabitler))).toEqual([null, null, null, 'ilerleme'])
    expect(kartAynaYeri(null, ICERIK.dersler.get('P12')!.sabitler)).toBeNull()
    expect(DersKartiDtoSemasi.shape.aynaYeri.isOptional()).toBe(true)
  })

  it('`kart.aynaYeri` + `.deger` EN + TR katalogda; GENEL (P12 öneki yok); Onay 234 ONAY → defterde değil (manifest = soz-374)', () => {
    const kat = (dil: string) => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8')) as Record<string, string>
    const [EN, TR] = [kat('en'), kat('tr')]
    expect([EN['kart.aynaYeri'], EN['kart.aynaYeri.deger'], TR['kart.aynaYeri'], TR['kart.aynaYeri.deger']]).toEqual(['MIRROR IN', 'TRAIN › PROGRESS', 'AYNA', 'TRAIN › İLERLEME'])
    const man = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8')).i18n
    expect(['train:kart.aynaYeri', 'train:kart.aynaYeri.deger'].filter((k) => man.onaysiz.tr.includes(k))).toEqual([]) // Onay 234 ONAY (mühür `sk-train-etiket` onay 234)
    expect([...SOZ_374_I18N_ONAYSIZ].sort()).toEqual([...man.onaysiz.tr].sort())
  })
})
