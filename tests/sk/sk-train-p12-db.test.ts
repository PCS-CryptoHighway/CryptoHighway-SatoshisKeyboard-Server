/**
 * SK TRAIN · P12 «Loss mirror» — DB uçtan uca · S-P12-2 (2026-11-07)
 * `P12-PLAN-2026-11-06.md` §3 «Tur açma kapılarının sırası» · «Elle kapatma kararının kapıları» (d1 E2) · kabul S-P12-2:
 * (c) tur açma kapıları · (d) elle kapatma kapıları · (e) elle dolum + yarış testi (`kararAniKilitte`, d1 E3) · (g) HAND kapanışı ile
 * izleme kaydı aynı işlemde · (i) BITTI seferin karnesi izleme çözülünce yeniden yazılır (K2: ödül/seri kancası yok) · (k) ödül yolu
 * kapanan seferde bir kez · (l) VOID tur sayılmaz, 10. KAPANDI → BITTI · İlerleme `kayipAynasi` = son biten P12 karnesinin alt kümesi.
 * Mumlar gerçek: 15m = P01 vektörünün kapanmış 15m mumları (ATR). İşlemler bu dosyada kurulan aggTrade satırlarıdır (motorun
 * sırasını ve kapılarını sınar; pilotla birebir değerler saf testte gerçek C-P12 kaydıyla, `sk-train-kalip-p12`).
 */
import fs from 'fs'
import path from 'path'

import prisma from '../../src/core/config/db'
import redisClient from '../../src/core/config/redis'
import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import { trainIcerigiOku, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import { trainIlerleme } from '../../src/features/sk-train/ilerleme.service'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { aggTradeOrnegi, kapanmisAtr, p12Plani } from '../../src/features/sk-train/kalip/tp-sl-tur'
import { MUM_GECIKME_MS, MumHatti, ORNEK_TIK_BASI_SAYFA, type IslemKaydiKaynagi, type MumKaynagi } from '../../src/features/sk-train/mum.service'
import { IlerlemeDtoSemasi, KayipAynasiDtoSemasi, P12OnizlemeDtoSemasi, TpSlGorunurDurumSemasi } from '../../src/features/sk-train/train.schema'
import { TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const P01V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p01.json'), 'utf8'))
type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
const M15: Mum[] = (P01V.atrMumlari.mumlar as Satir[]).map(mum)
/** Son 15m mumu «hazır» olduktan sonra; bütün turlar bir sonraki 15m mumu kapanmadan (≤ 14 dk) oynanır. */
const DONEM = M15[M15.length - 1]!.closeTime + 1 + MUM_GECIKME_MS + 1_000
const FIYAT = M15[M15.length - 1]!.close

const ICERIK = trainIcerigiOku()
/** Sefer yalnız `yayinda` derste açılır; P12 bugün yayında değil (S-P12-3 yayına alır) → testte yayında kopyası. */
const YAYIN: TrainIcerigi = { ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P12' ? { ...d, durum: 'yayinda' } : d])) as TrainIcerigi['dersler'] }

const UID = 'sk_train_p12_oyuncu_01'
let simdi = 0
let canli: CanliFiyat | null = null
let okuma = 0
let mumYok = false
let islemKaydi: IslemKaydiKaynagi = { getir: async () => null }
const kancalar: string[] = []
const kaynak: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    okuma += 1
    const m = !mumYok && sembol === 'BTCUSDT' && aralik === '15m' ? M15 : []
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
    kancalar: { kaynak: 'test', turKapanisi: async (id) => void kancalar.push(`turKapanisi:${id}`), seferSonu: async (id) => void kancalar.push(`seferSonu:${id}`) },
    islemKaydi: { getir: (...a) => islemKaydi.getir(...a) },
    mumlar: kaynak,
    uyu: async (ms) => void (simdi += ms),
    rastgele: () => 0.5,
  }
  return new TurServisi(ortam)
}
const an = (ms: number) => {
  simdi = ms
  canli = { sembol: 'BTCUSDT', fiyat: FIYAT, zamanMs: ms - 500 }
}
const islem = (T: number, p: number, a: number) => aggTradeOrnegi({ a, p, q: 0, T })
const ac = (svc: TurServisi, seferId: string, karar: unknown, anahtar?: string) => svc.turAc(UID, seferId, { kalip: 'tp-sl-tur', karar }, anahtar)
const kapatIste = (svc: TurServisi, turId: string, karar: unknown = { islem: 'kapat' }) => svc.kararVer(UID, turId, { karar })
async function hata(f: () => Promise<unknown>): Promise<Herhangi> {
  try {
    await f()
  } catch (h) {
    return h
  }
  throw new Error('hata bekleniyordu')
}
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms))
const pozisyon = async (turId: string) => motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as Herhangi

/**
 * Bir P12 turu: `bas` anında aç → (elle) `bas + 20 s` ŞİMDİ KAPAT → istekten sonraki ilk işlem `p` → KAPANDI.
 * `fiyat(d)`: dolum işleminin fiyatı (d = turun kilitli durumu); `elle` false → istek yok, işlem seviyeye değmeli.
 */
async function tur(svc: TurServisi, seferId: string, bas: number, elle: boolean, fiyat: (d: Herhangi) => number, a: number) {
  an(bas)
  const { tur: t } = await ac(svc, seferId, {}, `t-${a}`)
  const d = await pozisyon(t.id)
  const req = bas + 20_000
  if (elle) {
    an(req)
    await kapatIste(svc, t.id)
  }
  an(req + 10_000)
  await svc.mumlariIsle(t.id, [islem(req + 1, fiyat(d), a)], new Date(simdi))
  return { turId: t.id, d, req }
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
    data: { id: UID, username: 'trp12_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  })
  okuma = 0
  mumYok = false
  islemKaydi = { getir: async () => null }
  kancalar.length = 0
  an(DONEM)
}, 60_000)

describe('P12 · DB · tur açma kapıları (§3 sırası; her kapı öncekiler geçerken tek başına) (c)', () => {
  it('1 dış gövde 400 → 2 sefer yok 404 → 3 aynı anahtar önceki tur → 3b kalıp yanlış 400 → 4 açık tur 400 (mum okunmadan, P01 sözü)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    expect([sefer.hedefTur, sefer.baslangicP1x]).toEqual([10, 0])
    expect(await hata(() => svc.turAc(UID, sefer.id, { kalip: 5 }))).toMatchObject({ kod: 'INVALID_DECISION', message: 'Invalid round body' })
    expect(await hata(() => ac(svc, 'yok', {}))).toMatchObject({ statusCode: 404, code: 'CAMPAIGN_NOT_FOUND' })
    const a = await ac(svc, sefer.id, {}, 'k-a')
    expect([a.yeni, a.tur.durum]).toEqual([true, 'ACIK'])
    expect(await ac(svc, sefer.id, { tpAtr: 9 }, 'k-a')).toMatchObject({ yeni: false, tur: { id: a.tur.id } })
    expect(await hata(() => svc.turAc(UID, sefer.id, { kalip: 'ikili', karar: {} }, 'k-b'))).toMatchObject({ kod: 'INVALID_DECISION', message: 'Wrong round kind for this lesson' })
    const once = okuma
    expect(await hata(() => ac(svc, sefer.id, {}, 'k-b'))).toMatchObject({ kod: 'INVALID_DECISION', message: 'A round is already open' })
    expect(okuma).toBe(once)
  }, 60_000)

  it('3a sefer ACIK değil → 409 CAMPAIGN_CLOSED (alanlı gövde de: 400 değil)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'BITTI' } })
    expect(await hata(() => ac(svc, sefer.id, { tpAtr: 2 }, 'x'))).toMatchObject({ kod: 'CAMPAIGN_CLOSED' })
  }, 60_000)

  it('5 iç karar {} strict → 6 ATR ölçülemiyor / canlı bayat 409 MARKET_OFFLINE → 7 yalnız hedef dolu 409; hiçbirinde tur doğmaz', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    mumYok = true // kapı 5 kapı 6'dan önce: ATR ölçülemezken de alanlı gövde 400 (mum okunmaz)
    const once = okuma
    for (const k of [{ tpAtr: 2 }, { slAtr: 1 }, { islem: 'kapat' }]) expect(await hata(() => ac(svc, sefer.id, k))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(okuma).toBe(once)
    expect(await hata(() => ac(svc, sefer.id, {}))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    mumYok = false
    canli = { ...canli!, zamanMs: simdi - TAZE_MS - 1 }
    expect(await hata(() => ac(svc, sefer.id, {}))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    an(DONEM)
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { bitenTur: 10 } })
    expect(await hata(() => ac(svc, sefer.id, {}))).toMatchObject({ kod: 'CAMPAIGN_CLOSED', ayrinti: { neden: 'hedef-tur' } })
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(0)
  }, 60_000)

  it('tur: iç karar {ders P12, tpAtr 2, slAtr 1, ATR 15m Wilder}; aralık "1s"; DTO kararı {}; görünür durum P12 + plan, kapatIstegiMs null; önizleme şemadan geçer', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    const o = P12OnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, {}))
    const atr = kapanmisAtr(M15, simdi, 14)!.atr
    expect([o.ders, o.atr!.deger, o.plan!.tp]).toEqual(['P12', atr, p12Plani(trainIcerigiOku().dersler.get('P12')!.sabitler, FIYAT, atr).tp])
    expect(await hata(() => svc.onizleme(UID, sefer.id, { tpAtr: '2' }))).toMatchObject({ kod: 'INVALID_DECISION' })
    const { tur: t } = await ac(svc, sefer.id, {}, 'g')
    const db = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t.id } })
    expect(db.kararJson).toEqual({ ders: 'P12', tpAtr: 2, slAtr: 1, atr, atrMumMs: M15[M15.length - 1]!.openTime, atrMumSayisi: 500, atrAraligi: '15m' })
    expect([db.aralik, t.karar]).toEqual(['1s', {}])
    const g = TpSlGorunurDurumSemasi.parse(t.gorunurDurum)
    expect([g.ders, g.kapatIstegiMs, g.plan !== null, g.girisMs]).toEqual(['P12', null, true, canli!.zamanMs])
  }, 60_000)
})

describe('P12 · DB · elle kapatma kapıları (d1 E2 sırası) (d)', () => {
  it('1 dış gövde 400 → 2 tur yok 404 → 3 terminal 409 → 5 canlı bayat 409 (ikinci dokunuş da; P01 turuna da) → 8 iç strict 400 · ilk istek 200 · ikinci istek 200 ve kapatIstegiMs değişmez', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    const { tur: t } = await ac(svc, sefer.id, {}, 'e1')
    expect(await hata(() => svc.kararVer(UID, t.id, { islem: 'kapat' }))).toMatchObject({ kod: 'INVALID_DECISION', message: 'Invalid decision body' })
    expect(await hata(() => kapatIste(svc, 'yok'))).toMatchObject({ statusCode: 404, code: 'ROUND_NOT_FOUND' })
    // 5: çevrimdışı → 409 kalıptan ÖNCE (bozuk iç karar da 409 alır; ikinci dokunuş da)
    an(DONEM + 5_000)
    canli = { ...canli!, zamanMs: simdi - TAZE_MS - 1 }
    expect(await hata(() => kapatIste(svc, t.id))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    expect(await hata(() => kapatIste(svc, t.id))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    expect(await hata(() => kapatIste(svc, t.id, { islem: 'tut' }))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    expect((await pozisyon(t.id)).kapatIstegiMs).toBeNull()
    an(DONEM + 6_000)
    expect(await hata(() => kapatIste(svc, t.id, { islem: 'kapat', x: 1 }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    const r1 = await kapatIste(svc, t.id)
    expect([r1.durum, TpSlGorunurDurumSemasi.parse(r1.gorunurDurum).kapatIstegiMs]).toEqual(['ACIK', DONEM + 6_000])
    an(DONEM + 8_000)
    const r2 = await kapatIste(svc, t.id)
    expect([r2.durum, TpSlGorunurDurumSemasi.parse(r2.gorunurDurum).kapatIstegiMs]).toEqual(['ACIK', DONEM + 6_000])
    expect(await prisma.skTrainDolum.count({ where: { turId: t.id } })).toBe(1) // kararVer dolum yazmaz (yalnız giriş)
    // 3: terminal → 409 ROUND_CLOSED (dolumdan sonra gelen dokunuş)
    an(DONEM + 12_000)
    await svc.mumlariIsle(t.id, [islem(DONEM + 6_001, FIYAT + 1, 11)], new Date(simdi))
    expect(await hata(() => kapatIste(svc, t.id))).toMatchObject({ kod: 'ROUND_CLOSED' })
  }, 60_000)

  it('P01 turuna ŞİMDİ KAPAT: çevrimiçi 400 (P01 mesajı aynen) · çevrimdışı 409 MARKET_OFFLINE (yayındaki davranış)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P01', 'en')
    const { tur: t } = await ac(svc, sefer.id, { tpAtr: 1, slAtr: 1 }, 'p01')
    expect(await hata(() => kapatIste(svc, t.id))).toMatchObject({ kod: 'INVALID_DECISION', message: 'P01 rounds take no in-round decision (the ticket is locked)' })
    canli = { ...canli!, zamanMs: simdi - TAZE_MS - 1 }
    expect(await hata(() => kapatIste(svc, t.id))).toMatchObject({ kod: 'MARKET_OFFLINE' })
  }, 60_000)

  it('7 kilit içinde terminal → 409 ROUND_CLOSED: dokunuş kilidi beklerken tur dolumla kapanır (d1 K10)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    const { tur: t } = await ac(svc, sefer.id, {}, 'k7')
    an(DONEM + 5_000)
    let birak!: () => void
    const tutucu = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SkTrainSefer" WHERE id = ${sefer.id} FOR UPDATE`
      const kapanis = new Promise<void>((r) => (birak = r))
      await kapanis
      await tx.skTrainTur.update({ where: { id: t.id }, data: { durum: 'KAPANDI', kapandi: new Date(simdi) } })
    }, { timeout: 20_000 })
    await bekle(200)
    const dokunus = hata(() => kapatIste(svc, t.id)) // kapı 3'ü geçti (tur ACIK), kilitte bekler
    await bekle(400)
    birak()
    await tutucu
    expect(await dokunus).toMatchObject({ kod: 'ROUND_CLOSED' })
  }, 60_000)
})

describe('P12 · DB · elle dolum + yarış (e) · aynı işlemde izleme (g)', () => {
  it('istekten sonraki ilk işlem: istek öncesi işlem tetiklemez; HAND o işlemden; izleme satırı KAPANDI ile birlikte (tp · sl · t1)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    const { tur: t } = await ac(svc, sefer.id, {}, 'h1')
    const d = await pozisyon(t.id)
    an(DONEM + 3_000)
    await svc.mumlariIsle(t.id, [islem(DONEM + 1_000, d.giris + 1, 1)], new Date(simdi)) // istek öncesi
    an(DONEM + 4_000)
    await kapatIste(svc, t.id)
    expect(await prisma.skTrainIzleme.count()).toBe(0)
    an(DONEM + 12_000)
    await svc.mumlariIsle(t.id, [islem(DONEM + 3_999, d.giris + 2, 2), islem(DONEM + 4_000, d.giris + 3, 3), islem(DONEM + 4_500, d.giris + 4, 4)], new Date(simdi))
    const db = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t.id } })
    const s = db.sonucJson as Herhangi
    expect([db.durum, s.res, s.cikis, s.t1, s.kapatIstegiMs, s.izleme]).toEqual(['KAPANDI', 'HAND', d.giris + 3, DONEM + 4_000, DONEM + 4_000, { tp: d.tp, sl: d.sl }])
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId: t.id } })
    expect([z.tp.toNumber(), z.sl.toNumber(), Number(z.t1Ms), z.durum]).toEqual([d.tp, d.sl, DONEM + 4_000, 'IZLENIYOR'])
  }, 60_000)

  it('TP / SL kapanışında izleme kaydı açılmaz (istek olsa da seviye önce)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    const a = await tur(svc, sefer.id, DONEM, true, (d) => d.tp + 1, 1)
    const b = await tur(svc, sefer.id, DONEM + 60_000, false, (d) => d.sl - 1, 2)
    const sa = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.turId } })).sonucJson as Herhangi
    const sb = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: b.turId } })).sonucJson as Herhangi
    expect([sa.res, sa.cikis, sb.res, 'izleme' in sa, 'izleme' in sb]).toEqual(['TP', a.d.tp, 'SL', false, false])
    expect(await prisma.skTrainIzleme.count()).toBe(0)
  }, 60_000)

  it('yarış (d1 E3): hat kilidi önce alıp istek öncesi işlemleri tüketirse karar anı KİLİT İÇİNDEKİ saat → dolum yine istekten sonraki ilk işlem', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    const { tur: t } = await ac(svc, sefer.id, {}, 'y1')
    const d = await pozisyon(t.id)
    const X = DONEM + 10_000
    an(X)
    let birak!: () => void
    const tutucu = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SkTrainSefer" WHERE id = ${sefer.id} FOR UPDATE`
      await new Promise<void>((r) => (birak = r))
    }, { timeout: 20_000 })
    await bekle(200)
    // hat önce sıraya girer: X'ten SONRAKİ işlem (istek henüz yazılmadı) — eski yerde karar anı X olurdu, bu işlem istekten sonraki «ilk» sayılmazdı
    const hat = svc.mumlariIsle(t.id, [islem(X + 100, d.giris + 1, 1)], new Date(X + 2_000))
    await bekle(300)
    const dokunus = kapatIste(svc, t.id) // karar anı kilitten önce X okunur …
    await bekle(300)
    an(X + 3_000) // … kilit alındığında saat X + 3 s (hattın son tiki < bu an)
    birak()
    await tutucu
    await hat
    await dokunus
    const dv = await pozisyon(t.id)
    expect(dv.kapatIstegiMs).toBe(X + 3_000)
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t.id } })).durum).toBe('ACIK') // X + 100 işlemi HAND yazmadı
    an(X + 12_000)
    await svc.mumlariIsle(t.id, [islem(X + 2_999, d.giris + 2, 2), islem(X + 3_001, d.giris + 3, 3)], new Date(simdi))
    const s = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t.id } })).sonucJson as Herhangi
    expect([s.res, s.t1, s.cikis]).toEqual(['HAND', X + 3_001, d.giris + 3])
  }, 60_000)
})

describe('P12 · DB · sefer: VOID sayılmaz (l) · BITTI karnesi + ödül bir kez (k) · izleme çözülünce karne yeniden (i) · ilerleme aynası', () => {
  it('9 KAPANDI + 1 VOID → ACIK; 10. KAPANDI → BITTI; karne (puan yok, cümle var); izleme sonra çözülür → karneJson + kayipAynasi güncel, kanca yok; yeni sefer açılınca da', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    const turlar: Array<{ turId: string; d: Herhangi; req: number }> = []
    // 9 kapanan tur: 3 elle (kazanç, kayıp, kazanç) + TP/SL karışık; her tur ≤ 60 sn
    const plan: Array<[boolean, (d: Herhangi) => number]> = [
      // elle kazanç = TP'nin hemen altı (net > 0: brüt 2 ATR'ye yakın, ücret düşülmüş); elle kayıp = girişin altı (ücretle eksi)
      [true, (d) => d.tp - 0.5], [false, (d) => d.tp + 1], [true, (d) => d.giris - 40], [false, (d) => d.sl - 1], [false, (d) => d.tp + 2],
      [true, (d) => d.tp - 0.6], [false, (d) => d.sl - 2], [false, (d) => d.tp + 3], [false, (d) => d.sl - 3],
    ]
    for (const [i, [elle, f]] of plan.entries()) turlar.push(await tur(svc, sefer.id, DONEM + i * 60_000, elle, f, i + 1))
    // VOID tur sayılmaz
    an(DONEM + 9 * 60_000)
    const { tur: v } = await ac(svc, sefer.id, {}, 't-void')
    an(DONEM + 9 * 60_000 + 5_000)
    await svc.voidEt(v.id, 'market-data-unavailable', {}, new Date(simdi))
    let s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } })
    expect([s.durum, s.bitenTur]).toEqual(['ACIK', 9])
    // R6: VOID'den sonra açılan turun girişi VOID anından sonraki taze canlı örnek
    const sonOn = await tur(svc, sefer.id, DONEM + 9 * 60_000 + 20_000, true, (d) => d.giris - 30, 10)
    expect(sonOn.d.girisMs).toBeGreaterThan(DONEM + 9 * 60_000 + 5_000)
    s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } })
    expect([s.durum, s.bitenTur]).toEqual(['BITTI', 10])
    expect(kancalar.filter((k) => k.startsWith('seferSonu'))).toEqual([`seferSonu:${sefer.id}`])
    expect(kancalar.filter((k) => k.startsWith('turKapanisi'))).toHaveLength(10)
    const k0 = s.karneJson as Herhangi
    expect([k0.n, k0.h, k0.void, k0.kalan, k0.izleniyor, 'puan' in k0, Array.isArray(k0.cumle) && k0.cumle.length > 0]).toEqual([10, 4, 1, 0, 4, false, true])
    expect(k0.turlar.filter((x: Herhangi) => x.res === 'HAND').map((x: Herhangi) => x.sonra)).toEqual([null, null, null, null])
    // İlerleme: son biten P12 karnesinin alt kümesi
    const i0 = IlerlemeDtoSemasi.parse(await trainIlerleme(UID))
    expect(i0.kayipAynasi).toEqual(KayipAynasiDtoSemasi.parse({ ...Object.fromEntries(Object.keys(KayipAynasiDtoSemasi.shape).filter((a) => a !== 'seferId').map((a) => [a, k0[a]])), seferId: sefer.id }))
    // yeni sefer (KARAR 147) → biten seferin izlemesi kesilmez
    an(DONEM + 11 * 60_000)
    const yeni = (await svc.seferAc(UID, 'P12', 'en')).sefer
    expect(yeni.id).not.toBe(sefer.id)
    const kanca0 = [...kancalar]
    // ilk elle tur (kazanç) sonrası TP'ye değer
    const ilk = turlar[0]!
    expect(Number((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: ilk.turId } })).netP1x)).toBeGreaterThan(0) // elle KAZANÇ
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId: ilk.turId } })
    an(DONEM + 12 * 60_000)
    await svc.izlemeIsle(z.id, [islem(DONEM + 11 * 60_000 + 1, ilk.d.tp + 5, 900)], new Date(simdi))
    s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } })
    const k1 = s.karneJson as Herhangi
    expect([k1.hwTp, k1.hwBitti, k1.izleniyor, k1.turlar[0].sonra, k1.turlar[0].sonraMs]).toEqual([1, 1, 3, 'TP', DONEM + 11 * 60_000 + 1])
    expect([s.durum, s.bitenTur]).toEqual(['BITTI', 10])
    expect(kancalar).toEqual(kanca0) // K2: ödül/seri kancası yok
    const i1 = IlerlemeDtoSemasi.parse(await trainIlerleme(UID))
    expect([i1.kayipAynasi!.seferId, i1.kayipAynasi!.hwTp, i1.kayipAynasi!.hwIzleniyor]).toEqual([sefer.id, 1, k1.hwIzleniyor])
    expect(i1.kayipAynasi!.oran).toBe(k1.oran)
  }, 120_000)

  it('iki biten P12 seferi: ayna en geç biten seferin karnesinden (açılış sırası değil)', async () => {
    const svc = kur()
    const k = (n: number) => ({ n, w: 1, l: n - 1, hw: 1000, hl: 2000, oran: 2, h: 0, hwTp: 0, hwBitti: 0, hwIzleniyor: 0, hwVoid: 0, hlSl: 0, hlBitti: 0, hlIzleniyor: 0, hlVoid: 0, netP1x: 5, ucretP1x: 3 })
    const a = (await svc.seferAc(UID, 'P12', 'en')).sefer
    await prisma.skTrainSefer.update({ where: { id: a.id }, data: { durum: 'BITTI', bitti: new Date(DONEM + 2 * 3_600_000), karneJson: k(10) } })
    const b = (await svc.seferAc(UID, 'P12', 'en')).sefer
    await prisma.skTrainSefer.update({ where: { id: b.id }, data: { durum: 'BITTI', bitti: new Date(DONEM + 3_600_000), karneJson: k(9) } })
    const i = IlerlemeDtoSemasi.parse(await trainIlerleme(UID))
    expect([i.kayipAynasi!.seferId, i.kayipAynasi!.n]).toEqual([a.id, 10])
  }, 60_000)

  it('biten P12 seferi yoksa kayipAynasi null (süren sefer gösterilmez)', async () => {
    const svc = kur()
    const { sefer } = await svc.seferAc(UID, 'P12', 'en')
    await tur(svc, sefer.id, DONEM, true, (d) => d.giris + 10, 1)
    expect(IlerlemeDtoSemasi.parse(await trainIlerleme(UID)).kayipAynasi).toBeNull()
    // süren seferin karnesi yazılmış olsa da ayna yalnız BİTEN seferden (ACIK sefer gösterilmez)
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { karneJson: { n: 1 }, bitti: new Date(simdi) } })
    expect(IlerlemeDtoSemasi.parse(await trainIlerleme(UID)).kayipAynasi).toBeNull()
  }, 60_000)
})

describe('P12 · R2 ölçümü (P12-PLAN §8 R2 · K5): aynı sembolde çok izleme, geride kalan izleme, canlı tur gecikmesi', () => {
  it('25 izleme 2 sa geride: tikte izleme grubu TEK istek (N ile çoğalmaz), en geride kalanın imlecinden; açık tur kendi imlecinden; süre kaydı', async () => {
    const svc = kur()
    const t1ler: number[] = []
    let sefer = (await svc.seferAc(UID, 'P12', 'en')).sefer
    for (let i = 0; i < 25; i++) {
      if (i > 0 && i % 10 === 0) {
        an(DONEM + i * 30_000)
        sefer = (await svc.seferAc(UID, 'P12', 'en')).sefer
      }
      const r = await tur(svc, sefer.id, DONEM + i * 30_000, true, (d) => d.giris + 1, i + 1)
      t1ler.push(r.req + 1)
    }
    expect(await prisma.skTrainIzleme.count({ where: { durum: 'IZLENIYOR' } })).toBe(25)
    // açık tur (aynı sembol) sıçramadan önce açılır: o da 2 sa geride kalır, ama kendi grubunda kendi imlecinden okunur
    an(DONEM + 25 * 30_000)
    const { tur: acik } = await ac(svc, sefer.id, {}, 'r2-acik')
    const acikImlec = motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: acik.id } })).sonucJson).sonIslenenMumMs as number | null
    const istekler: Array<[number, number]> = []
    islemKaydi = { getir: async (_s, bas, son) => (istekler.push([bas, son]), { ornekler: [], tamamMs: son, sayfa: 1 }) }
    const hat = new MumHatti(svc, { getir: async () => [] as Mum[] }, { islemKaydi })
    an(t1ler[t1ler.length - 1]! + 2 * 3_600_000)
    const b0 = Date.now()
    await hat.tikle(new Date(simdi))
    const tikMs = Date.now() - b0
    expect(istekler).toHaveLength(2) // 25 izleme → bir grup, bir istek · açık tur → kendi grubu, bir istek (N ile çoğalmaz)
    const izlemeIstegi = istekler.find(([bas]) => bas === Math.min(...t1ler) + 1) // en geride kalanın imlecinden
    const turIstegi = istekler.find(([bas]) => bas !== Math.min(...t1ler) + 1)
    expect([izlemeIstegi !== undefined, turIstegi![0] > Math.max(...t1ler)]).toEqual([true, true]) // tur isteği izlemenin gerisinden başlamaz
    if (acikImlec !== null) expect(turIstegi![0]).toBe(acikImlec + 1)
    const z = await prisma.skTrainIzleme.findMany({ select: { sonIslenenMs: true } })
    expect(new Set(z.map((x) => Number(x.sonIslenenMs))).size).toBe(1) // hepsi aynı kapsam sonuna ilerledi
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: acik.id } })).durum).toBe('ACIK')
    const izlemeTikiMs = tikMs
    // ölçüm notu (DURUM'a): tik başına grup bütçesi ORNEK_TIK_BASI_SAYFA sayfa × 1000 işlem
    console.info(`[R2] izleme=25 · izleme grubu istek/tik=1 · ilk tik ${izlemeTikiMs} ms (25 izleme çözülmeden ilerledi) · grup bütçesi ${ORNEK_TIK_BASI_SAYFA}×1000 işlem/tik`)
  }, 180_000)
})
