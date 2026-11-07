/**
 * TRAIN · S-P17-2 kabul (a) — kalıp `kabul-ret` ↔ C-P17 vektörü (`tests/sk/train/vektorler/p17.json`: pilotun kendi kilit ve
 * puan kodu, gerçek Binance BTCUSDT 1m/1h/4h kline + gerçek `/aggTrades` dakikaları). Ders sabitleri = `dersler/p17.json`.
 *
 *  K — kilit: kapanmış pencere 119 / 89 (d1 K1) · ATR = pilot `watr` (119) bayt bayt, 120 ve 500 ile FARKLI · `judge` (taraf ·
 *      boşluk · boy · uzaklık · `hist` 1sa + 4sa) · ZIYARET_YOK reddi (`redler`).
 *  Y — yol: motorun adımları (dakika başına `islemKaydiGerekir` → işlem kaydı ya da mum; kayıt yoksa `kismiVoid`) · İSTENEN kayıt
 *      dakikaları = pilotun `needs` dakikaları (küme eşit) · sonuç alanları (durum · değme · kapanış sayısı · en iyi · sonuç anı ·
 *      doğru okuma) pilotla aynı; gecikmeli 1sa kapanışı (d1 E2) pilotun ayrı 1sa serisiyle aynı sonucu verir.
 *      Bilinçli sapma (d1 K4): boş işlem kaydı = «o dakikada işlem yok» (pilot VOID) — vakası ayrıca yazılı.
 *  C — cümle: pilot `sentence` sayıları = ürün cümle girdisi (fitil dalı · ziyaret dalı · boş).
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { wilderAtr } from '../../src/features/sk-train/atr'
import type { DersSabitleri, TurGorunumu } from '../../src/features/sk-train/kalip.arayuz'
import {
  kabulRetCumleGirdisi,
  kabulRetDakikaBasi,
  kabulRetIslemKaydiGerekir,
  kabulRetKalibi,
  kabulRetSabitleri,
  kabulRetSerileri,
  kabulRetTaslagi,
  type KabulRetBolgesi,
  type KabulRetKarari,
  type KabulRetTurDurumu,
} from '../../src/features/sk-train/kalip/kabul-ret'
import { aggTradeOrnegi } from '../../src/features/sk-train/mum.service'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KOK = path.join(__dirname, '../..')
const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p17.json'), 'utf8')) as Herhangi
const DERS = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p17.json'), 'utf8')) as { sabitler: DersSabitleri }
const S = DERS.sabitler
const C = kabulRetSabitleri(S)
const DK = 60_000

const mumH = (a: number[]): Mum => ({ openTime: a[0]!, open: a[1]!, high: a[2]!, low: a[3]!, close: a[4]!, volume: a[5]!, closeTime: a[6]! })
const havuz1m = new Map<number, number[]>((V.havuz1m as number[][]).map((r) => [r[0]!, r]))
const mum1m = (g: number): Mum => {
  const r = havuz1m.get(g)
  if (!r) throw new Error(`havuzda 1m yok: ${g}`)
  return { openTime: g, open: r[1]!, high: r[2]!, low: r[3]!, close: r[4]!, volume: 0, closeTime: g + DK - 1 }
}
/** `[aggId, T, p, …]` → gerçek aggTrade örnekleri (ürünün `aggTradeOrnegi` biçimi; adet vektörde yok → 0). */
const islemler = (dizi: number[]): Mum[] => {
  const out: Mum[] = []
  for (let i = 0; i < dizi.length; i += 3) out.push(aggTradeOrnegi({ a: dizi[i], T: dizi[i + 1], p: dizi[i + 2], q: 0 })!)
  return out
}

interface VBolge { id: string; girdi: Herhangi; kilit: Herhangi; sonuc: Herhangi }
const seferler = V.seferler as { bolgeler: VBolge[]; kilitMumlari1h: number[][]; kilitMumlari4h: number[][]; aralik1m: [number, number]; islemDakikalari: string[] }[]

/** Pilotun kilit penceresi (limit 120 / 90, oluşan mum dahil) → ürünün kapanmış mumları (kilit anından önce kapanan). */
const kapanmis = (dizi: number[][], kilitMs: number) => dizi.map(mumH).filter((m) => m.closeTime < kilitMs)

describe('K · kilit (pilot judge · watr · hist)', () => {
  it.each(seferler.flatMap((s) => s.bolgeler.map((z) => [z.id, s, z] as const)))('%s', (_id, s, z) => {
    const L = z.girdi.kilitMs as number
    const m1 = kapanmis(s.kilitMumlari1h, L)
    const m4 = kapanmis(s.kilitMumlari4h, L)
    expect([m1.length, m4.length]).toEqual([C.NK, C.NK4]) // d1 K1: 119 / 89
    const seri = kabulRetSerileri(C, m1, m4)
    expect(seri.atr).toBe(z.kilit.atr119)
    expect(seri.atr).not.toBe(z.kilit.atr120)
    expect(seri.atr).not.toBe(z.kilit.atr500)
    const t = kabulRetTaslagi(C, seri.atr, z.girdi.kilitFiyat, { a: z.girdi.y0, b: z.girdi.y1, dokunus: false }, 0, seri.m1, seri.m4)
    const j = z.kilit.j
    expect([t.sekil.y0, t.sekil.y1]).toEqual([z.girdi.y0, z.girdi.y1])
    expect({ side: t.side, gap: t.gap, wAtr: t.wAtr, dAtr: t.dAtr, h: t.h, h4: t.h4, ok: t.neden === null }).toEqual({ side: j.side, gap: j.gap, wAtr: j.wAtr, dAtr: j.dAtr, h: j.h, h4: j.h4, ok: j.ok })
  })

  it('redler: «5 gündür buraya gelmedi» → ZIYARET_YOK (pilot `!h.n`)', () => {
    for (const r of V.redler as Herhangi[]) {
      const m1 = kapanmis(r.kilitMumlari1h, r.girdi.kilitMs)
      const atr = wilderAtr(m1, C.ATRN)!
      const t = kabulRetTaslagi(C, atr, r.girdi.kilitFiyat, { a: r.girdi.y0, b: r.girdi.y1, dokunus: false }, 0, m1, [])
      expect([t.neden, t.side, t.gap, t.wAtr, t.dAtr, t.h]).toEqual(['ZIYARET_YOK', r.j.side, r.j.gap, r.j.wAtr, r.j.dAtr, r.j.h])
      expect(r.j.why).toBe('Price has not been here in 5 days. Mark a level it visited.')
    }
  })
})

/** Motorun bir sefer üzerindeki adımları (`tur.service › isle` · `mumlariIsle` · `voidEt` sırası), saf. */
function oynat(s: (typeof seferler)[number], vektorBitince = false) {
  const L = s.bolgeler[0]!.girdi.kilitMs as number
  const m1 = kapanmis(s.kilitMumlari1h, L)
  const m4 = kapanmis(s.kilitMumlari4h, L)
  const canli = { sembol: 'BTCUSDT', fiyat: s.bolgeler[0]!.girdi.kilitFiyat, zamanMs: L }
  // Ham karar (motor `istemciTurAc` çıktısı): açılışta motor `dogrula`yı çağırır, açık tura eklemede kalıbın `kararVer`i kendisi doğrular.
  const ham = (z: VBolge, n: number, aktif: number) => ({ id: z.id, cizim: { a: z.girdi.y0, b: z.girdi.y1, dokunus: false }, okuma: z.girdi.okuma, baglam: { mumlar1h: m1, mumlar4h: m4, aktif, n } })
  const ac = kabulRetKalibi.ac(S, kabulRetKalibi.dogrula(S, ham(s.bolgeler[0]!, 1, 0)), canli)
  let tur: { durum: string; durumVerisi: KabulRetTurDurumu; sonIslenenMumMs: number | null } = { durum: ac.durum, durumVerisi: ac.durumVerisi, sonIslenenMumMs: null }
  const gor = () => tur as unknown as TurGorunumu<KabulRetKarari, KabulRetTurDurumu>
  s.bolgeler.slice(1).forEach((z, i) => {
    const a = kabulRetKalibi.kararVer!(S, gor(), ham(z, i + 2, i + 1), canli, L)
    tur = { ...tur, durum: a.durum, durumVerisi: a.durumVerisi }
  })
  const istenen: string[] = []
  let vektorBitti: string | null = null
  for (let g = s.aralik1m[0]; g <= s.aralik1m[1] && tur.durum === 'ACIK'; g += DK) {
    const m = mum1m(g)
    if (kabulRetIslemKaydiGerekir(S, tur.durumVerisi, m)) {
      const anahtar = `${g}-${g + DK - 1}`
      istenen.push(anahtar)
      const kayit = (V.islemler as Record<string, number[] | null>)[anahtar]
      if (kayit === undefined) {
        if (!vektorBitince) throw new Error(`pilotun istemediği kayıt dakikası: ${anahtar}`)
        vektorBitti = anahtar // d1 K4 sapması: pilot burada VOID'di, kaydı istemedi → vektör buradan ötesini taşımaz (ölçülemedi)
        break
      }
      if (kayit === null) {
        const k = kabulRetKalibi.kismiVoid!(S, gor(), 'VERI_YOK', { eksikMumMs: g, eksikMum: { o: m.open, h: m.high, l: m.low, c: m.close }, kaynak: 'aggTrades' })!
        tur = { durum: k.adim.durum, durumVerisi: k.adim.durumVerisi, sonIslenenMumMs: k.sonIslenenMumMs }
        continue
      }
      for (const o of islemler(kayit)) {
        const a = kabulRetKalibi.ilerlet(S, gor(), [o])
        tur = { ...tur, durum: a.durum, durumVerisi: a.durumVerisi }
        if (a.durum !== 'ACIK') break
      }
      tur = { ...tur, sonIslenenMumMs: g }
    } else {
      const a = kabulRetKalibi.ilerlet(S, gor(), [m])
      tur = { durum: a.durum, durumVerisi: a.durumVerisi, sonIslenenMumMs: g }
    }
  }
  // Pilot `catchUp` sonu `expireTo(end)`: sıradaki dakikanın başı (motor bunu sıradaki mumla yapar).
  if (tur.durum === 'ACIK' && !vektorBitti) kabulRetDakikaBasi(C, tur.durumVerisi, s.aralik1m[1] + DK)
  return { tur, istenen, vektorBitti }
}

const K4_SAPMASI = new Set(['bos-kayit-yakin'])
const sonuclar = new Map<string, KabulRetBolgesi>()

describe('Y · yol (pilot catchUp → needs → trades/onPrice → onClose → expireTo)', () => {
  it.each(seferler.filter((s) => !s.bolgeler.some((z) => K4_SAPMASI.has(z.id))).map((s) => [s.bolgeler.map((z) => z.id).join('+'), s] as const))('%s', (_ad, s) => {
    const { tur, istenen } = oynat(s)
    expect(istenen.sort()).toEqual([...s.islemDakikalari].sort())
    for (const z of s.bolgeler) {
      const u = tur.durumVerisi.bolgeler.find((b) => b.id === z.id)!
      sonuclar.set(z.id, u)
      const p = z.sonuc
      expect({ st: u.st, touchT: u.touchT ?? null, touchP: u.touchP ?? null, closes: u.closes ?? null, resT: u.resT ?? null, dogru: u.dogru })
        .toEqual({ st: p.st === 'turned' ? 'held' : p.st === 'through' ? 'broken' : p.st, touchT: p.touchT ?? null, touchP: p.touchP ?? null, closes: p.closes6 ?? null, resT: p.resT ?? null, dogru: p.dogru })
      if (p.best !== undefined) expect(u.best).toBeCloseTo(p.best, 9)
      expect(u.ol).toEqual({ fitil: p.wick, govde1: p.bodyC, govde4: p.bodyC4, ziyaret: p.visits, inK: p.inK })
    }
  })

  it('d1 K4 bilinçli sapma: boş işlem kaydı dakikası «işlem yok» — pilot VOID, ürün değme görmez, bölge bekler ve sıradaki uzanan dakikayı ister', () => {
    const s = seferler.find((x) => x.bolgeler.some((z) => K4_SAPMASI.has(z.id)))!
    const bos = s.islemDakikalari[0]!
    expect((V.islemler as Record<string, number[]>)[bos]).toEqual([])
    expect(s.bolgeler.find((z) => z.id === 'bos-kayit-yakin')!.sonuc.st).toBe('void') // pilot
    const { tur, istenen, vektorBitti } = oynat(s, true)
    expect(istenen[0]).toBe(bos) // aynı dakika istendi (needs aynı)
    const g = Number(bos.split('-')[0])
    expect(vektorBitti).toBe(`${g + DK}-${g + 2 * DK - 1}`) // ürün: bölge beklemede, sıradaki dakika da uzanıyor → kayıt ister
    const [yakin, uzak] = ['bos-kayit-yakin', 'bos-kayit-uzak'].map((id) => tur.durumVerisi.bolgeler.find((z) => z.id === id)!)
    expect([yakin!.st, yakin!.resT, uzak!.st]).toEqual(['wait', undefined, 'wait'])
    // Ötesi (yakın bölgenin ürün sonucu · uzak bölgenin SINANMADI'sı): vektör pilotun VOID'inden sonra kayıt taşımaz → ölçülemedi.
    for (const z of [yakin!, uzak!]) sonuclar.set(z.id, z)
  })
})

describe('C · cümle (pilot sentence)', () => {
  it.each((V.cumleler as Herhangi[]).map((c) => [c.ad, c] as const))('%s', (_ad, c) => {
    const zs = (c.bolgeler as string[]).map((id) => sonuclar.get(id)!)
    expect(zs.every(Boolean)).toBe(true)
    const g = kabulRetCumleGirdisi(C, zs)
    const sayilar = (c.cumle.en as string).match(/\d+/g)!.map(Number)
    const beklenen = [g.ok, g.n, g.retDondu.a, g.retDondu.b, g.kabulDonmedi.a, g.kabulDonmedi.b,
      ...(g.fitil ? [g.fitil.esik, g.fitil.a, g.fitil.b, g.fitil.c, g.fitil.d] : []),
      ...(g.ziyaret ? [g.ziyaret.a, g.ziyaret.b, g.ziyaret.many, g.ziyaret.c, g.ziyaret.d] : [])]
    expect(beklenen).toEqual(sayilar)
  })
})
