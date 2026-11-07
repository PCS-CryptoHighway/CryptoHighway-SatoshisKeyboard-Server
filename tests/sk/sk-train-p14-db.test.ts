/**
 * S-P14-2b (P14-PLAN §3 · denetim N1 · kabul (j)) — DB tur makinesiyle uçtan uca, gerçek P14 dersi (`p14.json`, burada
 * yayında zorlanır) ve gerçek C-P14 vektörü (`eth-ucuz-yetis-7x1h`: ETH · $5.000 · 7 × 1h · YETİŞ · seçim HIZLI).
 * Açılış: kapanmış 1d mumlar sunucunun okuması (motorun mum kaynağı) → adımlar `TurServisi.mumlariIsle` ile (worker'ın yolu:
 * adım örneği + arada kapanan günün son 1m mumu) → bitiş örneği. GET /sefer `gorunurDurum` = `p14GorunurDurum`; kapanışta
 * sefer karnesi (`karneJson`) = `p14Karnesi`; adım zilleri (K8) gelen kutusuna; BIRAK → VOID, karne yok.
 * (j) 1d tarihçe: önizleme + tur açılışı aynı gün sınırında TEK 1d okuması (önizleme memosu); adımlar 1d okumaz.
 * Yalnız `…_test` DB'ye yazar.
 */
import fs from 'fs'
import os from 'os'
import path from 'path'

import prisma from '../../src/core/config/db'
import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import type { TrainBildirimi } from '../../src/features/sk-train/bildirim'
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import type { CanliFiyat, DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { p14GorunurDurum, p14Karnesi, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { fiyatOrnegi } from '../../src/features/sk-train/kalip/zamana-yayma'
import type { P14Durumu, P14Sonucu } from '../../src/features/sk-train/kalip/zamana-yayma-p14'
import type { MumKaynagi } from '../../src/features/sk-train/mum.service'
import { P14GorunurDurumSemasi, P14KarnesiSemasi, P14OnizlemeDtoSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema'
import { TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KOK = path.join(__dirname, '../..')
const DERS_DIZINI = path.join(KOK, 'src/content/sk/train/dersler')
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p14.json'), 'utf8'))
const V = (VEKTOR.seferler as Herhangi[]).find((x) => x.ad === 'eth-ucuz-yetis-7x1h')!
const GUNLER: Array<[number, number]> = VEKTOR.gunluk[V.cfg.sym]
const G = 864e5

function yayindaIcerik(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-p14-'))
  fs.mkdirSync(path.join(kok, 'dersler'))
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()))
  fs.copyFileSync(path.join(KOK, 'src/content/sk/train/index.json'), path.join(kok, 'index.json'))
  for (const f of fs.readdirSync(DERS_DIZINI).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, f), 'utf8'))
    const y = { ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } }
    fs.writeFileSync(path.join(kok, 'dersler', f), JSON.stringify(y))
  }
  return trainIcerigiOku(kok)
}

const ICERIK = yayindaIcerik()
const SB = ICERIK.dersler.get('P14')!.sabitler as DersSabitleri
let simdi = 0
let canli: CanliFiyat | null = null
const ziller: TrainBildirimi[] = []
const okumalar: string[] = []
/** X22 N3: sembolün borsadaki ilk günü (Binance `klines` bundan önce mum vermez); 0 = tam geçmiş. */
let listelemeMs = 0
/** Gerçek ETH 1d kapanışları (vektörün `gunluk`u) — motorun mum kaynağı; her okuma sayılır (kabul j). */
const gunlukMumlar: Mum[] = GUNLER.map(([T, c]) => ({ openTime: T - G + 1, closeTime: T, open: c, high: c, low: c, close: c, volume: 0 }))
const mumKaynagi: MumKaynagi = {
  getir: async (sembol, aralik, bas, limit) => {
    okumalar.push(`${sembol}|${aralik}`)
    return sembol === V.cfg.sym && aralik === '1d' ? gunlukMumlar.filter((m) => m.openTime >= Math.max(bas, listelemeMs)).slice(0, limit) : []
  },
} as MumKaynagi
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async (s) => (canli && canli.sembol === s ? canli : null) },
  kaliplar: trainKalipKaydi,
  icerik: () => ICERIK,
  bildir: async (b) => {
    ziller.push(b)
  },
  pushIptal: async () => undefined,
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  mumlar: mumKaynagi,
  derinlik: async () => ({ durum: 'OFFLINE', sebep: 'BAG' }),
})
const UID = 'sk_train_p14_oyuncu_01'
const KARAR = { sembol: V.cfg.sym, tutar: V.cfg.amount, adim: V.cfg.n, aralik: V.cfg.iv, baslangic: V.cfg.start, secim: V.cfg.pick }

describe('S-P14-2b · DB: P14 dersi uçtan uca (gerçek ETH 7 × 1h vektörü)', () => {
  let svc: TurServisi
  beforeAll(async () => {
    await resetDatabase()
    await prisma.user.create({
      data: { id: UID, username: UID.slice(-16), email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    })
  }, 60_000)
  afterAll(async () => {
    await prisma.$disconnect()
  })
  beforeEach(async () => {
    await prisma.skTrainDolum.deleteMany({})
    await prisma.skTrainTur.deleteMany({})
    await prisma.skTrainSefer.deleteMany({})
    ziller.length = 0
    okumalar.length = 0
    listelemeMs = 0
    simdi = V.cfg.basMs + 500
    canli = { sembol: V.cfg.sym, fiyat: V.adimlar[0].dolum.p, zamanMs: V.cfg.basMs }
    svc = new TurServisi(ortam())
  })

  async function planAc() {
    const s = (await svc.seferAc(UID, 'P14', 'en')).sefer
    const o = P14OnizlemeDtoSemasi.parse(await svc.onizleme(UID, s.id, { sembol: V.cfg.sym, tutar: String(V.cfg.amount), adim: String(V.cfg.n), aralik: V.cfg.iv, baslangic: V.cfg.start }))
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'zamana-yayma', karar: KARAR })
    return { seferId: s.id, turId: tur.id, o }
  }
  /** Worker gibi: her adımın örneği (önce arada kapanan günlerin son 1m mumu), `sinir` adıma kadar; sonra bitiş. */
  async function besle(turId: string, sinir = Infinity) {
    let son = V.cfg.basMs
    const olaylar = [...V.adimlar.slice(1, Math.min(V.adimlar.length, sinir)).map((a: Herhangi) => a.dolum), ...(sinir === Infinity ? [V.bitis] : [])]
    for (const d of olaylar) {
      const gunSonu = GUNLER.filter(([T]) => T >= son && T < d.T).map(([T, c]): Mum => ({ openTime: T - 59_999, closeTime: T, open: c, high: c, low: c, close: c, volume: 0 }))
      son = d.T
      simdi = d.T + 5_001
      const t = await svc.mumlariIsle(turId, [...gunSonu, fiyatOrnegi(d.T, d.p, d.kaynak)], new Date(simdi))
      if (t.durum !== 'ACIK') return
    }
  }
  const durumVerisi = async (turId: string) => motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as P14Durumu

  it('önizleme göstergesi = vektörün 1. adım puanı; açık plan: gorunurDurum = son taze canlıyla `p14GorunurDurum`; taze değilse canlı sayılar null', async () => {
    const { seferId, turId, o } = await planAc()
    expect(o.gosterge!.puan).toBeCloseTo(V.adimlar[0].puan, 9)
    expect(o.gosterge!.gun).toBe(V.adimlar[0].pencere)
    // düz plan ücreti = vektörde düz planın gerçek dolumlarının defter ücreti (aynı kural, aynı tutarlar)
    expect(o.ucret.duz * 100).toBe(Math.round(V.adimlar.reduce((t: number, a: Herhangi) => t + Math.round(a.aP * 0.001 * 100), 0)))
    await besle(turId, 3) // 3 adım işlendi
    const d = await durumVerisi(turId)
    expect(d.k).toBe(3)
    canli = { sembol: V.cfg.sym, fiyat: V.adimlar[2].dolum.p * 1.01, zamanMs: simdi - 1_000 }
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, seferId))
    const g = P14GorunurDurumSemasi.parse(s.turlar[0]!.gorunurDurum)
    expect(g).toEqual(p14GorunurDurum(SB, d, canli, true))
    expect([g.adim, g.siradakiAdimMs, g.turBitisMs, g.canli]).toEqual([3, V.cfg.basMs + 3 * 36e5, null, { fiyat: canli.fiyat, zamanMs: canli.zamanMs }])
    expect(g.gosterge).not.toBeNull()
    expect(g.adimlar.map((a) => a.not)).toEqual(V.adimlar.slice(0, 3).map((a: Herhangi) => a.not))
    expect((s.turlar[0]!.karar as Herhangi).gunler).toBeUndefined() // iç karar istemciye gün listesiz
    canli = { ...canli, zamanMs: simdi - TAZE_MS - 1 }
    const b = P14GorunurDurumSemasi.parse((await svc.sefer(UID, seferId)).turlar[0]!.gorunurDurum)
    expect(b).toEqual(p14GorunurDurum(SB, d, null, true))
    expect([b.canli, b.fark, b.gosterge, b.planlar.paced.net]).toEqual([null, null, null, null])
    expect(okumalar.filter((x) => x.endsWith('|1d'))).toHaveLength(1) // (j) önizleme + açılış tek 1d okuması; adımlar okumaz
  })

  it('plan bitince: sefer BITTI; karne = `p14Karnesi` (şema, defter farkı, pilot dalı cümle); adım zilleri K8 sözleriyle', async () => {
    const { seferId, turId } = await planAc()
    await besle(turId)
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, seferId))
    expect([s.durum, s.turlar[0]!.durum]).toEqual(['BITTI', 'KAPANDI'])
    const k = P14KarnesiSemasi.parse(s.karne)
    const sonuc = k.plan as unknown as P14Sonucu
    expect(k).toEqual(p14Karnesi(sonuc as unknown as Record<string, unknown>))
    expect(k.defterFarki.onde).toBe(V.onde)
    expect(k.cumle[0]!.anahtar).toBe(V.onde === 'paced' ? 'hizliOnde' : V.onde === 'flat' ? 'duzOnde' : 'berabere')
    expect(sonuc.adimlar.map((a) => [a.k, a.not])).toEqual(V.adimlar.map((a: Herhangi) => [a.k, a.not]))
    for (const [i, a] of sonuc.adimlar.entries()) {
      expect(a.puan!).toBeCloseTo(V.adimlar[i].puan, 9)
      expect(a.bUsd).toBeCloseTo(V.adimlar[i].bP, 9)
    }
    expect([sonuc.bitisFiyati, sonuc.planlar.paced.dolumSayisi]).toEqual([V.bitis.p, V.ozet.B.fills])
    expect(k.puan).toBeNull()
    const g = P14GorunurDurumSemasi.parse(s.turlar[0]!.gorunurDurum)
    const satir = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })
    expect([g.canli, g.fark, g.siradakiAdimMs, g.adim, g.turBitisMs]).toEqual([null, null, null, V.cfg.n, satir.kapandi!.getTime()])
    // K8: worker'ın işlediği her adım zile tek kayıt (push yok), adım sırasıyla; hızlı almadıysa «yalnız düz aldı»
    const adimZilleri = ziller.filter((z) => z.olay.startsWith(`tur:${turId}:adim:`))
    expect(adimZilleri.map((z) => z.olay)).toEqual(V.adimlar.slice(1).map((_: unknown, i: number) => `tur:${turId}:adim:${i + 2}`))
    expect(adimZilleri.every((z) => z.aksiyon === false)).toBe(true)
    for (const [i, z] of adimZilleri.entries()) {
      const a = V.adimlar[i + 1]
      expect(z.metin.en.govde).toMatch(new RegExp(a.bP > 0 ? `^Step ${i + 2} / 7: both plans bought at \\$` : `^Step ${i + 2} / 7: flat bought at \\$.*, paced did not\\.$`))
      expect(z.metin.tr.govde).toMatch(new RegExp(a.bP > 0 ? `^Adım ${i + 2} / 7: iki plan da \\$` : `^Adım ${i + 2} / 7: düz plan \\$.* hızlı plan almadı\\.$`))
      expect(z.veri).toMatchObject({ adim: String(i + 2), toplamAdim: '7', turId, seferId })
    }
    expect(adimZilleri.some((z) => /paced did not/.test(z.metin.en.govde))).toBe(true) // vektörde nobuy adımı var
  })

  it('X22 N3 · 100 günlük sembol: önizleme göstergesi 100 günle, tur açılır (iç karar 100 gün); 59 günde önizleme göstergesiz, açılış 409 GOSTERGE_YOK', async () => {
    const kapanmis = gunlukMumlar.filter((m) => m.closeTime < V.cfg.basMs)
    listelemeMs = kapanmis[kapanmis.length - 100]!.openTime
    const { turId, o } = await planAc()
    expect(o.gosterge!.gun).toBe(100)
    const dv = await durumVerisi(turId)
    expect(dv.gunler).toHaveLength(100)
    expect(dv.gunler[0]![0]).toBe(kapanmis[kapanmis.length - 100]!.closeTime)
    listelemeMs = kapanmis[kapanmis.length - 59]!.openTime
    svc = new TurServisi(ortam()) // önizleme memosu süreç içi: yeni servis = boş memo (aynı gün sınırı, gerçek son mum)
    const s = (await svc.seferAc(UID, 'P14', 'en')).sefer
    const o2 = P14OnizlemeDtoSemasi.parse(await svc.onizleme(UID, s.id, { sembol: V.cfg.sym }))
    expect(o2.gosterge).toBeNull()
    const okuma = okumalar.length
    const h = await svc.turAc(UID, s.id, { kalip: 'zamana-yayma', karar: KARAR }).catch((x) => x)
    expect([h.kod, h.ayrinti?.neden, h.ayrinti?.gun]).toEqual(['MARKET_OFFLINE', 'GOSTERGE_YOK', 59]) // X49: gerçek gün sayısı
    expect(okumalar.length - okuma).toBe(0) // X49: 59 günlük gerçek cevap memoda; açılış kilidi yeni istek atmaz
  })

  it('X22 N4 · imleç null iken ilk adımın kaydı tavana takıldı (DB `voidEt`): yalnız adım VOID, imleç null, tur sürer ve kapanır', async () => {
    const { turId } = await planAc()
    const once = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })
    expect(motorOku(once.sonucJson).sonIslenenMumMs).toBeNull()
    const dv0 = await durumVerisi(turId)
    const t = await svc.voidEt(turId, 'market-data-unavailable', { eksikMumMs: dv0.startAt + dv0.ivMs, kaynak: 'aggTrades' }, new Date(simdi))
    expect([t.durum, motorOku(t.sonucJson).sonIslenenMumMs, t.acilisMumMs]).toEqual(['ACIK', null, null])
    const dv = await durumVerisi(turId)
    expect([dv.k, dv.adimlar[1]!.not, dv.adimlar[1]!.kaynak]).toEqual([2, 'void', 'void'])
    await besle(turId)
    const son = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })
    expect(son.durum).toBe('KAPANDI')
    expect((son.sonucJson as Herhangi).voidAdim).toBe(1)
  })

  it('plan bırakıldı (VOID): kayıt kalır, gorunurDurum canlı sayı göstermez; karne yok', async () => {
    const { seferId, turId } = await planAc()
    await besle(turId, 3)
    simdi += 1_000
    await svc.kararVer(UID, turId, { karar: { eylem: 'birak' } })
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, seferId))
    expect([s.durum, s.turlar[0]!.durum]).toEqual(['ACIK', 'VOID'])
    const g = P14GorunurDurumSemasi.parse(s.turlar[0]!.gorunurDurum)
    expect([g.canli, g.fark, g.adim]).toEqual([null, null, 3])
    expect(s.karne).toBeNull()
    expect(s.araKarne).toBeNull()
  })
})
