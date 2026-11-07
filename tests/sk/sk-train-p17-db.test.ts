/**
 * S-P17-2 (P17-PLAN §3 kabul S-P17-2 · d2) — DB tur makinesiyle uçtan uca, gerçek P17 dersi (`p17.json`, burada yayında
 * zorlanır) ve C-P17 vektörünün gerçek kaydı (S-donmus-ret seferi: kilit 1h/4h, 1m yol, işlem kaydı dakikaları).
 * Kilit: istemci her bölgeyi aynı `turAc` ucundan yollar (d2); 2. bölge açık tura eklenir. Yol: `TurServisi.mumlariIsle`
 * (worker yolu) — uzanan dakikada motor `islemKaydiGerekir` sorar, kaydı alır, örnekleri sırayla verir; uzanmayan dakikada
 * kayıt İSTENMEZ (istek sayısı = pilot dakikaları). Kayıt alınamazsa `voidEt` `eksikMum` ayrıntısıyla → yalnız uzanan bölge VOID
 * (d1 E1), öteki sürer. GET /sefer `gorunurDurum` şemayla (sayaç · ATR · olay); önizleme (Q1) şemayla. Yalnız `…_test` DB.
 */
import fs from 'fs'
import os from 'os'
import path from 'path'

import prisma from '../../src/core/config/db'
import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import type { KabulRetTurDurumu } from '../../src/features/sk-train/kalip/kabul-ret'
import { IslemKaydiYok, aggTradeOrnegi, type IslemKaydiKaynagi, type MumKaynagi } from '../../src/features/sk-train/mum.service'
import { KabulRetGorunurDurumSemasi, KabulRetOnizlemeDtoSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema'
import { TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service'
import { resetDatabase } from '../utils/resetDatabase'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KOK = path.join(__dirname, '../..')
const DERS_DIZINI = path.join(KOK, 'src/content/sk/train/dersler')
const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p17.json'), 'utf8')) as Herhangi
const SEF = (V.seferler as Herhangi[]).find((s) => s.bolgeler[0].id === 'S-donmus-ret')
const Z0 = SEF.bolgeler[0]
const L: number = Z0.girdi.kilitMs
const ATR: number = Z0.kilit.atr119
const DK = 60_000

function yayindaIcerik(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-p17-'))
  fs.mkdirSync(path.join(kok, 'dersler'))
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()))
  fs.copyFileSync(path.join(KOK, 'src/content/sk/train/index.json'), path.join(kok, 'index.json'))
  for (const f of fs.readdirSync(DERS_DIZINI).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, f), 'utf8'))
    fs.writeFileSync(path.join(kok, 'dersler', f), JSON.stringify({ ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } }))
  }
  return trainIcerigiOku(kok)
}
const ICERIK = yayindaIcerik()

const mh = (a: number[]): Mum => ({ openTime: a[0]!, open: a[1]!, high: a[2]!, low: a[3]!, close: a[4]!, volume: a[5]!, closeTime: a[6]! })
const M1H = (SEF.kilitMumlari1h as number[][]).map(mh)
const M4H = (SEF.kilitMumlari4h as number[][]).map(mh)
const havuz = new Map<number, number[]>((V.havuz1m as number[][]).map((r) => [r[0]!, r]))
const mum1m = (g: number): Mum => { const r = havuz.get(g)!; return { openTime: g, open: r[1]!, high: r[2]!, low: r[3]!, close: r[4]!, volume: 0, closeTime: g + DK - 1 } }

let simdi = 0
let canli: CanliFiyat | null = null
const okumalar: string[] = []
const kayitIstekleri: string[] = []
let kayitYok = false
const mumKaynagi: MumKaynagi = {
  getir: async (sembol, aralik, bas, limit) => {
    okumalar.push(`${sembol}|${aralik}`)
    const kaynak = aralik === '1h' ? M1H : aralik === '4h' ? M4H : []
    return kaynak.filter((m) => m.openTime >= bas).slice(0, limit)
  },
} as MumKaynagi
const islemKaynagi: IslemKaydiKaynagi = {
  getir: async (_s, bas, son) => {
    const anahtar = `${bas}-${son}`
    kayitIstekleri.push(anahtar)
    const k = (V.islemler as Record<string, number[] | null>)[anahtar]
    if (kayitYok || !k) return null
    const ornekler = []
    for (let i = 0; i < k.length; i += 3) ornekler.push(aggTradeOrnegi({ a: k[i], T: k[i + 1], p: k[i + 2], q: 0 })!)
    return { ornekler, tamamMs: son, sayfa: 1 }
  },
}
const ortam = (): TurOrtami => ({
  db: prisma, saat: () => simdi, tazeMs: TAZE_MS,
  canli: { son: async (s) => (canli && canli.sembol === s ? canli : null) },
  kaliplar: trainKalipKaydi, icerik: () => ICERIK,
  bildir: async () => undefined, pushIptal: async () => undefined, yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: islemKaynagi, mumlar: mumKaynagi, derinlik: async () => ({ durum: 'OFFLINE', sebep: 'BAG' }),
})
const UID = 'sk_train_p17_oyuncu_01'
const yakin = { a: Z0.girdi.y0, b: Z0.girdi.y1, dokunus: false }
const p = Z0.girdi.kilitFiyat as number
const uzak = { a: p + 3 * ATR, b: p + 3.25 * ATR, dokunus: false }

describe('S-P17-2 · DB: P17 dersi uçtan uca (gerçek BTC kaydı)', () => {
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
    okumalar.length = 0
    kayitIstekleri.length = 0
    kayitYok = false
    simdi = L + 500
    canli = { sembol: 'BTCUSDT', fiyat: p, zamanMs: L }
    svc = new TurServisi(ortam())
  })

  async function ikiBolge() {
    const s = (await svc.seferAc(UID, 'P17', 'en')).sefer
    const r1 = await svc.turAc(UID, s.id, { kalip: 'kabul-ret', karar: { cizim: yakin, okuma: 'RET' } }, 'b1')
    const r2 = await svc.turAc(UID, s.id, { kalip: 'kabul-ret', karar: { cizim: uzak, okuma: 'KABUL' } }, 'b2')
    return { seferId: s.id, tur1: r1.tur, tur2: r2.tur }
  }
  const durumVerisi = async (turId: string) => motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as KabulRetTurDurumu
  /** Worker gibi: kilit dakikasından `bitis`e dek kapanmış 1m mumlar (işlem kaydı istenirse motor alır). */
  async function besle(turId: string, bitis: number) {
    const mumlar: Mum[] = []
    for (let g = SEF.aralik1m[0]; g <= bitis; g += DK) mumlar.push(mum1m(g))
    simdi = bitis + DK + 5_000
    return svc.mumlariIsle(turId, mumlar, new Date(simdi))
  }

  it('iki bölge aynı uçtan (d2): 2. bölge açık tura eklenir; kilit 1h NK + 4h NK4 okur; okumasız gövde 400', async () => {
    const { seferId, tur1, tur2 } = await ikiBolge()
    expect(tur2.id).toBe(tur1.id)
    const d = await durumVerisi(tur1.id)
    expect(d.bolgeler.map((z) => [z.id, z.n, z.okuma, z.st, z.atr])).toEqual([['b1', 1, 'RET', 'wait', ATR], ['b2', 2, 'KABUL', 'wait', ATR]])
    expect(okumalar.filter((x) => x === 'BTCUSDT|1h').length).toBeGreaterThan(0)
    expect(okumalar.filter((x) => x === 'BTCUSDT|4h').length).toBeGreaterThan(0)
    await expect(svc.turAc(UID, seferId, { kalip: 'kabul-ret', karar: { cizim: uzak } }, 'b3')).rejects.toMatchObject({ kod: 'INVALID_DECISION' })
  })

  it('yol: yalnız uzanan dakikaların kaydı istenir (= pilot), değme ve DÖNDÜ gerçek işlemlerle; RET doğru; görünür durum + önizleme şemayla', async () => {
    const { seferId, tur1 } = await ikiBolge()
    await besle(tur1.id, SEF.aralik1m[1])
    expect([...new Set(kayitIstekleri)].sort()).toEqual([...SEF.islemDakikalari].sort())
    const d = await durumVerisi(tur1.id)
    const z = d.bolgeler.find((x) => x.id === 'b1')!
    expect([z.st, z.touchT, z.touchP, z.resT, z.dogru]).toEqual(['held', Z0.sonuc.touchT, Z0.sonuc.touchP, Z0.sonuc.resT, true])
    canli = { sembol: 'BTCUSDT', fiyat: p, zamanMs: simdi - 1_000 }
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, seferId))
    const g = KabulRetGorunurDurumSemasi.parse(s.turlar[0]!.gorunurDurum)
    expect([g.sayac.acik, g.sayac.puanlanan, g.sayac.dogru, g.sayac.serbest]).toEqual([1, 1, 1, 1])
    expect(g.bolgeler[0]!.olay!.anahtar).toBe('train:p17.olay.held')
    const o = KabulRetOnizlemeDtoSemasi.parse(await svc.onizleme(UID, seferId, {}))
    expect([o.serbest, o.taslak]).toEqual([1, null])
  })

  it('kayıt alınamadı (motor tavanı): `voidEt` `eksikMum` ile → yalnız o dakikaya uzanan bölge VOID (d1 E1), uzak bölge bekler, tur sürer', async () => {
    const { tur1 } = await ikiBolge()
    kayitYok = true
    const ilk = Number((SEF.islemDakikalari[0] as string).split('-')[0])
    let hata: unknown = null
    try {
      await besle(tur1.id, ilk)
    } catch (e) {
      hata = e
    }
    expect(hata).toBeInstanceOf(IslemKaydiYok)
    const m = (hata as IslemKaydiYok).mum
    expect(m.openTime).toBe(ilk)
    await svc.voidEt(tur1.id, 'VERI_YOK', { sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: ilk, kaynak: 'aggTrades', eksikMum: { o: m.open, h: m.high, l: m.low, c: m.close } }, new Date(simdi))
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur1.id } })
    expect(t.durum).toBe('ACIK')
    const d = motorOku(t.sonucJson).durumVerisi as KabulRetTurDurumu
    expect(d.bolgeler.map((z) => [z.id, z.st])).toEqual([['b1', 'void'], ['b2', 'wait']])
  })
})
