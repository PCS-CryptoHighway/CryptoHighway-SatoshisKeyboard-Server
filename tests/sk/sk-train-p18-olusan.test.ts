/**
 * Y1-a · P18 nöbetinin oluşan dakika noktası (`Y1-AKIS-ISCISI-NOTU-2026-11-10.md` §2 A · §6; orkestra «ilerle» 11-10), DB'siz.
 * Veri: P18 vektörünün gerçek Binance 1m mumları (`train/vektorler/p18.json` › `vakalar[].k1`; oluşan mumun yerine aynı
 * şekilli gerçek bir dakika satırı verilir — okuyucu yalnız alan biçimine ve açılış anına bakar).
 *
 *   O1 okuyucu: yalnız `simdi`yi içeren mum · aynı 2 sn diliminde N çağrı = 1 istek · yeni dilim yeni istek · boş sonuç dilimde kalır ·
 *      borsa başka açılışlı satır verirse null · kopya döner
 *   O2 nokta (saf): pencere başından kapanmış dakikalar + oluşanın kısmi farkı, şeritle aynı tanım · pencere başında yalnız oluşan ·
 *      pencerenin bir dakikası eksikse (delik / 5 sn kapısı) null · oluşan yoksa null
 *   O3 kilit: kart ölçüsü (`bekleyenleriDene`) oluşan okuyucuyu HİÇ çağırmaz, sonuç okuyucu varken ve yokken birebir aynı
 *   O4 kilit: nöbet (`bekleme`) şerit · mumlar · hükümler okuyucu varken ve yokken birebir aynı; yalnız `olusan` (ve X223'ten beri
 *      `pencere`) dolar
 *   O5 bütçe: varsayılan oluşan kaynağı P18 spot kapısından `p18-olusan` adıyla ayırır; kapı kapalıysa ağa gidilmez
 */
import axios from 'axios'
import fs from 'fs'
import path from 'path'

import * as spot from '../../src/features/market/spot.butce'
import { P18_SPOT_TAVANI } from '../../src/features/market/spot.butce'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import { akisEkiKur } from '../../src/features/sk-train/kalip.kayit'
import { akisKalibi, akisSabitleri, type AkisKarti } from '../../src/features/sk-train/kalip/akis'
import { OLUSAN_ONBELLEK_MS, olusanKaynagi, olusanOkuyucu, type FarkKaynagi, type FarkMumu } from '../../src/features/sk-train/mum.service'
import { akisOlusanNoktasi, akisPiyasaMemoSifirla, type AkisOkuyuculari } from '../../src/features/sk-train/p18.okuma'

type Satir1 = [number, string, string, string, string, string, string, number]
interface Vaka { id: string; sym: string; W: number; k15: Array<[number, string, string, string]> | null; k1: Satir1[] | null; pencere: Satir1 | null; urun: null | { okuma: string; dX: number; pX: number; atr: number } }
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p18.json'), 'utf8'))
const DERS = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/train/dersler/p18.json'), 'utf8'))
const S = DERS.sabitler
const C = akisSabitleri(S)
const WIN = 900_000
const DK = 60_000
const GEC = 5_000

const M15 = new Map<string, Map<number, FarkMumu>>()
const M1 = new Map<string, Map<number, FarkMumu>>()
const koy = (m: Map<string, Map<number, FarkMumu>>, sym: string, x: FarkMumu) => (m.get(sym) ?? m.set(sym, new Map()).get(sym)!).set(x.acilisMs, x)
for (const v of V.vakalar as Vaka[]) {
  for (const [t, h, l, c] of v.k15 ?? []) if (!M15.get(v.sym)?.has(t)) koy(M15, v.sym, { acilisMs: t, o: c, h, l, c, hacim: '0', takerAlis: '0' })
  if (v.pencere) { const [t, o, h, l, c, hv, tb] = v.pencere; koy(M15, v.sym, { acilisMs: t, o, h, l, c, hacim: hv, takerAlis: tb }) }
  for (const [t, o, h, l, c, hv, tb] of v.k1 ?? []) koy(M1, v.sym, { acilisMs: t, o, h, l, c, hacim: hv, takerAlis: tb })
}
/** Kapanmış-mum okuyucusu (vektör; kapanmış + 5 sn süzgeci) — kart ve nöbetin bugünkü yolu. */
const fark = async (sym: string, aralik: string, bas: number, n: number, simdiMs: number): Promise<FarkMumu[] | null> => {
  const iv = aralik === '15m' ? WIN : DK
  const m = (aralik === '15m' ? M15 : M1).get(sym)
  if (!m) return null
  const out: FarkMumu[] = []
  for (let t = bas; t < bas + n * iv; t += iv) { const x = m.get(t); if (x && t + iv + GEC <= simdiMs) out.push(x) }
  return out
}
const OLCULU = (V.vakalar as Vaka[]).filter((v) => v.urun && v.k1 && v.k1.length === 15)
const birikim = (ms: readonly FarkMumu[]) => ms.reduce((t, m) => { const a = Number(m.takerAlis); return t + (a - (Number(m.hacim) - a)) }, 0)

afterEach(() => jest.restoreAllMocks())
beforeEach(() => akisPiyasaMemoSifirla())

describe('Y1-a · oluşan dakika', () => {
  it('O1 okuyucu: simdi\'yi içeren mum · 2 sn dilimi tek istek · yeni dilim yeni istek · boş sonuç dilimde kalır · başka açılış null · kopya', async () => {
    const v = OLCULU[0]!
    const dakika = v.W + 7 * DK
    const satir = M1.get(v.sym)!.get(dakika)!
    const istekler: Array<[string, string, number, number]> = []
    let cevap: FarkMumu[] | null = [satir]
    const kaynak: FarkKaynagi = { getir: async (s, a, b, n) => (istekler.push([s, a, b, n]), cevap) }
    const ok = olusanOkuyucu(kaynak)
    const t = dakika + 20_000 - (dakika + 20_000) % OLUSAN_ONBELLEK_MS
    const a = await Promise.all(Array.from({ length: 50 }, () => ok.oku(v.sym, '1m', t + 500)))
    expect(istekler).toEqual([[v.sym, '1m', dakika, 1]])
    expect(a.every((x) => x && x.acilisMs === dakika && x.takerAlis === satir.takerAlis)).toBe(true)
    a[0]!.takerAlis = 'bozuldu'
    expect((await ok.oku(v.sym, '1m', t + 1_000))!.takerAlis).toBe(satir.takerAlis)
    await ok.oku(v.sym, '1m', t + OLUSAN_ONBELLEK_MS)
    expect(istekler).toHaveLength(2)
    cevap = null
    expect(await ok.oku(v.sym, '1m', t + 2 * OLUSAN_ONBELLEK_MS)).toBeNull()
    expect(await ok.oku(v.sym, '1m', t + 2 * OLUSAN_ONBELLEK_MS + 1_000)).toBeNull()
    expect(istekler).toHaveLength(3)
    cevap = [M1.get(v.sym)!.get(dakika - DK)!]
    expect(await ok.oku(v.sym, '1m', t + 3 * OLUSAN_ONBELLEK_MS)).toBeNull()
    await ok.oku('ETHUSDT', '1m', t + 3 * OLUSAN_ONBELLEK_MS)
    expect(istekler).toHaveLength(5)
  })

  it('O2 nokta: pencere başından kapanmışlar + oluşan (şeritle aynı tanım) · pencere başı yalnız oluşan · eksik dakika null · oluşan yok null', () => {
    const v = OLCULU[0]!
    const k = [...M1.get(v.sym)!.values()].filter((m) => m.acilisMs >= v.W && m.acilisMs < v.W + WIN).sort((a, b) => a.acilisMs - b.acilisMs)
    const olusan = k[6]!
    const n = akisOlusanNoktasi(C, k.slice(0, 6), olusan)!
    expect(n.dakikaMs).toBe(olusan.acilisMs)
    expect(n.birikimli).toBe(birikim(k.slice(0, 7)))
    expect(akisOlusanNoktasi(C, [], k[0]!)).toEqual({ dakikaMs: v.W, birikimli: birikim([k[0]!]) })
    expect(akisOlusanNoktasi(C, [...k.slice(0, 3), ...k.slice(4, 6)], olusan)).toBeNull()
    expect(akisOlusanNoktasi(C, k.slice(0, 5), olusan)).toBeNull() // kapanıştan sonraki 5 sn: son dakika henüz hazır değil
    expect(akisOlusanNoktasi(C, k, null)).toBeNull()
  })

  it('O3 kilit: kart ölçüsü oluşan okuyucuyu çağırmaz; sonuç okuyucu varken ve yokken birebir aynı', async () => {
    const canli = async (sym: string): Promise<CanliFiyat | null> => ({ sembol: sym, fiyat: 100, zamanMs: 0 })
    let cagri = 0
    const olusan: AkisOkuyuculari['olusan'] = async () => { cagri += 1; throw new Error('kart ölçüsü oluşan mumu okumamalı') }
    const kos = async (o: AkisOkuyuculari, v: Vaka) => {
      const simdi = v.W + WIN + GEC
      const ek = akisEkiKur({ ...o, canli: async (s) => ({ ...(await canli(s))!, zamanMs: simdi - 1_000 }) })
      const kart = akisKalibi.ac(S, { islem: 'kart', sym: v.sym, W: v.W, kapandi: false, simdiMs: v.W, anahtar: null }, null)
      const tur = { kalip: 'akis' as const, durum: 'ACIK' as const, sembol: v.sym, aralik: '-', karar: {}, durumVerisi: kart.durumVerisi, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [] } as never
      const a = await ek.bekleyenleriDene!({ sabitler: S, tur, simdiMs: simdi, kaynak: { getir: async () => null }, butce: { al: () => true } as never, farkMumlari: (s, ar, b, n) => fark(s, ar, b, n, simdi) })
      return (a!.durumVerisi as { kartlar: AkisKarti[] }).kartlar[0]!
    }
    for (const v of OLCULU.slice(0, 6)) {
      const yok = await kos({ canli, fark }, v)
      const var_ = await kos({ canli, fark, olusan }, v)
      expect(var_).toEqual(yok)
      expect([yok.durum, yok.ol?.okuma, yok.ol?.dX, yok.ol?.pX]).toEqual(['CAGRI', v.urun!.okuma, v.urun!.dX, v.urun!.pX])
    }
    expect(cagri).toBe(0)
  })

  it('O4 kilit: nöbet şeridi · mumlar · hükümler aynı; yalnız `olusan` dolar (değeri şerit toplamı + oluşanın kısmi farkı)', async () => {
    const v = OLCULU[0]!
    const k = [...M1.get(v.sym)!.values()].filter((m) => m.acilisMs >= v.W && m.acilisMs < v.W + WIN).sort((a, b) => a.acilisMs - b.acilisMs)
    const olusanDk = k[9]!.acilisMs
    const simdi = olusanDk + 30_000
    // Oluşanın önündeki dakikalar kapanmış (simdi ≥ dakika + 1 dk + 5 sn); oluşan dakika kapanmış okuyucudan gelmez.
    const kapali = (s: string, a: string, b: number, n: number) => fark(s, a, b, n, simdi).then((m) => m?.filter((x) => a !== '1m' || x.acilisMs < olusanDk) ?? null)
    const canli = async () => null
    let istek = 0
    const ol: AkisOkuyuculari['olusan'] = async (s, a, t) => (istek += 1, s === v.sym && a === '1m' && t === simdi ? { ...k[9]! } : null)
    const b = { dersId: 'P18', sabitler: S, simdiMs: simdi, tazeMs: 5_000, turlar: [] } as never
    const once = (await akisEkiKur({ canli, fark: kapali }).bekleme!(b)).p18Izleme!
    akisPiyasaMemoSifirla()
    const sonra = (await akisEkiKur({ canli, fark: kapali, olusan: ol }).bekleme!(b)).p18Izleme!
    // X223: oluşan okuyucusu `pencere`yi de doldurur (aynı oluşan mumdan; `sk-x223-p18-pencere` W4) — kilit şerit · mumlar · hükümler için aynen.
    expect(sonra.map(({ olusan: _o, pencere: _p, ...x }) => x)).toEqual(once.map(({ olusan: _o, pencere: _p, ...x }) => x))
    expect(once.every((x) => x.olusan === null)).toBe(true)
    const bu = sonra.find((x) => x.sembol === v.sym)!
    expect(bu.olusan).toEqual({ dakikaMs: olusanDk, birikimli: birikim(k.slice(0, 10)) })
    expect(bu.serit[bu.serit.length - 1]!.birikimli).toBe(birikim(k.slice(0, 9)))
    expect(sonra.filter((x) => x.sembol !== v.sym).every((x) => x.olusan === null)).toBe(true)
    expect(istek).toBe(C.semboller.length)
  })

  it('O5 bütçe: varsayılan oluşan kaynağı P18 kapısından `p18-olusan` adıyla ayırır; kapı kapalıysa ağa gidilmez', async () => {
    const ayir = jest.spyOn(spot, 'spotAyir').mockResolvedValue({ tamam: false, neden: 'butce', bekleMs: 1 })
    const get = jest.spyOn(axios, 'get').mockRejectedValue(new Error('ağ yok (test)'))
    expect(await olusanOkuyucu(olusanKaynagi()).oku('BTCUSDT', '1m', 1_793_836_800_000 + 30_000)).toBeNull()
    expect(ayir.mock.calls.map((c) => [c[2], c[3], c[4]])).toEqual([[2, P18_SPOT_TAVANI, 'p18-olusan']])
    expect(get).not.toHaveBeenCalled()
  })
})
