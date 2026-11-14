/**
 * X223 · P18 nöbetinin oluşan pencere ölçüsü — `p18Izleme[].pencere` (add-only, KARAR 149; sayılar sunucuda, KARAR 146), DB'siz.
 * Kaynak: iOS X216 ölçümü (pilot `P18-T095` kare 2 «Bu pencere» kartı + çip deltası `liveWin` :764 ↔ Server satırında alan yok).
 * Veri: P18 vektörünün gerçek Binance 1m mumları (`train/vektorler/p18.json` › `vakalar[].k1`).
 *
 *   W1 saf: pencere [W, şimdi], oluşan dakika DAHİL — alınan = Σ takerAlis · satılan = Σ (hacim − takerAlis) · hacim = alınan + satılan
 *      (KARAR 158) · dX · pX = (oluşanın c −
 *      ilk dakikanın o) ÷ atr · W = oluşanın penceresi
 *   W2 pilot eşdeğeri: pilotun `liveWin`i testte birebir kurulur; vektörün ölçülü vakalarında her oluşan dakika konumu için aynı sonuç
 *   W3 null kapıları: oluşan yok · delik · kapanış sonrası 5 sn (son dakika henüz kapanmışlarda yok) · negatif / bozuk hacim ·
 *      hacim 0 → dX 0 (null değil) · ATR yok → pX null (pencere null değil)
 *   W4 nöbet: `bekleme` satırında `pencere` = saf ölçü (satırın ATR'siyle); oluşan okuyucusu yokken null; öteki alanlar birebir aynı
 *   W5 şema strict: alan zorunlu (null olabilir), fazla anahtar / dX aralık dışı / negatif hacim reddedilir; pX null kabul
 */
import fs from 'fs'
import path from 'path'

import { akisEkiKur } from '../../src/features/sk-train/kalip.kayit'
import { akisSabitleri } from '../../src/features/sk-train/kalip/akis'
import type { FarkMumu } from '../../src/features/sk-train/mum.service'
import { akisOlusanPenceresi, akisPiyasaMemoSifirla, type AkisOkuyuculari } from '../../src/features/sk-train/p18.okuma'
import { AkisOlusanPenceresiSemasi, P18IzlemeSatiriSemasi } from '../../src/features/sk-train/train.schema'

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
const fark = async (sym: string, aralik: string, bas: number, n: number, simdiMs: number): Promise<FarkMumu[] | null> => {
  const iv = aralik === '15m' ? WIN : DK
  const m = (aralik === '15m' ? M15 : M1).get(sym)
  if (!m) return null
  const out: FarkMumu[] = []
  for (let t = bas; t < bas + n * iv; t += iv) { const x = m.get(t); if (x && t + iv + GEC <= simdiMs) out.push(x) }
  return out
}
const OLCULU = (V.vakalar as Vaka[]).filter((v) => v.urun && v.k1 && v.k1.length === 15)
const pencereMumlari = (v: Vaka) => [...M1.get(v.sym)!.values()].filter((m) => m.acilisMs >= v.W && m.acilisMs < v.W + WIN).sort((a, b) => a.acilisMs - b.acilisMs)

/**
 * Pilot `liveWin` (P18-T095 :764) birebir: W..now dakikaları, en erken açılışın `o`'su, en geç kapanışın `c`'si, buy/sell toplamı.
 * Pilotun `m.b` dakika kaydı = { o, c, buy, sell, oA, cA } (oA/cA dakikanın açılış/kapanış anı).
 */
function pilotLiveWin(dakikalar: FarkMumu[], now: number, atr: number | null) {
  const W = Math.floor(now / WIN) * WIN
  const b = new Map(dakikalar.map((m) => {
    const buy = Number(m.takerAlis)
    return [m.acilisMs, { o: Number(m.o), c: Number(m.c), buy, sell: Number(m.hacim) - buy, oA: m.acilisMs, cA: m.acilisMs + DK - 1 }] as const
  }))
  const a = atr
  let o: number | null = null, c: number | null = null, oA = Infinity, cA = -1, buy = 0, sell = 0
  for (let tm = W; tm <= now; tm += DK) { const x = b.get(tm); if (!x) continue; if (x.oA < oA) { oA = x.oA; o = x.o } if (x.cA > cA) { cA = x.cA; c = x.c } buy += x.buy; sell += x.sell }
  if (o == null) return null
  const v = buy + sell
  return { W, dX: v > 0 ? (buy - sell) / v : 0, pX: a ? (c! - o) / a : null, alinan: buy, satilan: sell, hacim: v }
}

afterEach(() => jest.restoreAllMocks())
beforeEach(() => akisPiyasaMemoSifirla())

describe('X223 · P18 oluşan pencere ölçüsü', () => {
  it('W1 saf: [W, şimdi] oluşan DAHİL — alınan · satılan · dX · pX · W', () => {
    const v = OLCULU[0]!
    const k = pencereMumlari(v)
    const atr = v.urun!.atr
    const p = akisOlusanPenceresi(C, k.slice(0, 6), k[6]!, atr)!
    const yedi = k.slice(0, 7)
    const alinan = yedi.reduce((t, m) => t + Number(m.takerAlis), 0)
    const satilan = yedi.reduce((t, m) => t + (Number(m.hacim) - Number(m.takerAlis)), 0)
    expect(p.W).toBe(v.W)
    expect(p.alinan).toBeCloseTo(alinan, 9)
    expect(p.satilan).toBeCloseTo(satilan, 9)
    expect(p.hacim).toBe(p.alinan + p.satilan) // KARAR 158
    expect(p.hacim).toBeCloseTo(yedi.reduce((t, m) => t + Number(m.hacim), 0), 9)
    expect(p.dX).toBeCloseTo((alinan - satilan) / (alinan + satilan), 12)
    expect(p.pX).toBeCloseTo((Number(k[6]!.c) - Number(k[0]!.o)) / atr, 12)
    // Oluşan dakika DAHİL: oluşansız toplam farklı.
    expect(p.alinan).not.toBeCloseTo(k.slice(0, 6).reduce((t, m) => t + Number(m.takerAlis), 0), 9)
    // Pencere başı: yalnız oluşan.
    const ilk = akisOlusanPenceresi(C, [], k[0]!, atr)!
    expect(ilk).toMatchObject({ W: v.W, alinan: Number(k[0]!.takerAlis) })
    expect(ilk.pX).toBeCloseTo((Number(k[0]!.c) - Number(k[0]!.o)) / atr, 12)
    // Önceki pencerenin dakikaları sayılmaz (pencere başında sıfırdan).
    const onceki = [...M1.get(v.sym)!.values()].filter((m) => m.acilisMs < v.W)
    expect(akisOlusanPenceresi(C, [...onceki, ...k.slice(0, 6)], k[6]!, atr)).toEqual(p)
  })

  it('W2 pilot `liveWin` ile aynı: ölçülü vakalar × her oluşan dakika konumu', () => {
    let sinanan = 0
    for (const v of OLCULU) {
      const k = pencereMumlari(v)
      for (let i = 0; i < k.length; i++) {
        const now = k[i]!.acilisMs + 30_000
        const bizim = akisOlusanPenceresi(C, k.slice(0, i), k[i]!, v.urun!.atr)!
        const pilot = pilotLiveWin(k.slice(0, i + 1), now, v.urun!.atr)!
        expect(bizim.W).toBe(pilot.W)
        expect(bizim.alinan).toBeCloseTo(pilot.alinan, 9)
        expect(bizim.satilan).toBeCloseTo(pilot.satilan, 9)
        expect(bizim.hacim).toBeCloseTo(pilot.hacim, 9)
        expect(bizim.hacim).toBe(bizim.alinan + bizim.satilan)
        expect(bizim.dX).toBeCloseTo(pilot.dX, 12)
        expect(bizim.pX!).toBeCloseTo(pilot.pX!, 12)
        sinanan += 1
      }
    }
    expect(sinanan).toBeGreaterThanOrEqual(OLCULU.length * 15)
  })

  it('W3 null kapıları: oluşan yok · delik · 5 sn kapısı · bozuk hacim → null; hacim 0 → dX 0; ATR yok → pX null', () => {
    const v = OLCULU[0]!
    const k = pencereMumlari(v)
    const atr = v.urun!.atr
    expect(akisOlusanPenceresi(C, k.slice(0, 6), null, atr)).toBeNull()
    expect(akisOlusanPenceresi(C, [...k.slice(0, 3), ...k.slice(4, 6)], k[6]!, atr)).toBeNull() // delik
    expect(akisOlusanPenceresi(C, k.slice(0, 5), k[6]!, atr)).toBeNull() // kapanış sonrası 5 sn: son dakika henüz yok
    expect(akisOlusanPenceresi(C, k.slice(0, 6), { ...k[6]!, takerAlis: String(Number(k[6]!.hacim) + 1) }, atr)).toBeNull() // satılan < 0
    expect(akisOlusanPenceresi(C, k.slice(0, 6), { ...k[6]!, c: 'bozuk' }, atr)).toBeNull()
    const sifir = k.slice(0, 7).map((m) => ({ ...m, hacim: '0', takerAlis: '0' }))
    expect(akisOlusanPenceresi(C, sifir.slice(0, 6), sifir[6]!, atr)).toMatchObject({ dX: 0, alinan: 0, satilan: 0, hacim: 0 })
    const atrsiz = akisOlusanPenceresi(C, k.slice(0, 6), k[6]!, null)!
    expect(atrsiz.pX).toBeNull()
    expect(atrsiz.dX).toBe(akisOlusanPenceresi(C, k.slice(0, 6), k[6]!, atr)!.dX)
    expect(akisOlusanPenceresi(C, k.slice(0, 6), k[6]!, 0)!.pX).toBeNull()
  })

  it('W4 nöbet: `pencere` = saf ölçü (satırın ATR\'siyle); okuyucu yokken null; öteki alanlar birebir aynı; şema geçer', async () => {
    const v = OLCULU[0]!
    const k = pencereMumlari(v)
    const olusanDk = k[9]!.acilisMs
    const simdi = olusanDk + 30_000
    const kapali = (s: string, a: string, b: number, n: number) => fark(s, a, b, n, simdi).then((m) => m?.filter((x) => a !== '1m' || x.acilisMs < olusanDk) ?? null)
    const canli = async () => null
    const ol: AkisOkuyuculari['olusan'] = async (s, a, t) => (s === v.sym && a === '1m' && t === simdi ? { ...k[9]! } : null)
    const b = { dersId: 'P18', sabitler: S, simdiMs: simdi, tazeMs: 5_000, turlar: [] } as never
    const once = (await akisEkiKur({ canli, fark: kapali }).bekleme!(b)).p18Izleme!
    akisPiyasaMemoSifirla()
    const sonra = (await akisEkiKur({ canli, fark: kapali, olusan: ol }).bekleme!(b)).p18Izleme!
    expect(once.every((x) => x.pencere === null)).toBe(true)
    expect(sonra.map(({ olusan: _o, pencere: _p, ...x }) => x)).toEqual(once.map(({ olusan: _o, pencere: _p, ...x }) => x))
    const bu = sonra.find((x) => x.sembol === v.sym)!
    expect(bu.pencere).toEqual(akisOlusanPenceresi(C, k.slice(0, 9), k[9]!, bu.atr))
    expect(bu.pencere!.W).toBe(v.W)
    expect(sonra.filter((x) => x.sembol !== v.sym).every((x) => x.pencere === null)).toBe(true)
    for (const x of sonra) expect(() => P18IzlemeSatiriSemasi.parse(x)).not.toThrow()
  })

  it('W5 şema strict: alan zorunlu (null olabilir); fazla anahtar · dX aralık dışı · negatif hacim reddedilir; pX null kabul', () => {
    const satir = { sembol: 'BTCUSDT', atr: 10, mumlar: [], serit: [], olusan: null, hukumler: [] }
    expect(P18IzlemeSatiriSemasi.safeParse(satir).success).toBe(false) // pencere anahtarı yok
    expect(P18IzlemeSatiriSemasi.safeParse({ ...satir, pencere: null }).success).toBe(true)
    const p = { W: 1_793_836_800_000, dX: 0.15, pX: 0.16, alinan: 25.61, satilan: 19.07, hacim: 44.68 }
    expect(P18IzlemeSatiriSemasi.safeParse({ ...satir, pencere: p }).success).toBe(true)
    expect(AkisOlusanPenceresiSemasi.safeParse({ ...p, pX: null }).success).toBe(true)
    expect(AkisOlusanPenceresiSemasi.safeParse({ ...p, okuma: 'H' }).success).toBe(false) // hüküm yok
    expect(AkisOlusanPenceresiSemasi.safeParse({ ...p, dX: 1.01 }).success).toBe(false)
    expect(AkisOlusanPenceresiSemasi.safeParse({ ...p, satilan: -1 }).success).toBe(false)
    expect(AkisOlusanPenceresiSemasi.safeParse({ ...p, W: undefined }).success).toBe(false)
    expect(AkisOlusanPenceresiSemasi.safeParse({ ...p, hacim: undefined }).success).toBe(false) // KARAR 158: zorunlu
    expect(AkisOlusanPenceresiSemasi.safeParse({ ...p, hacim: -0.01 }).success).toBe(false)
  })
})
