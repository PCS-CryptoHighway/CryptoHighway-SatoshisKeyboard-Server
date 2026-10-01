/**
 * TRAIN · TS-2a — KALIP `tp-sl-tur` (P01 + P05) NÖBETİ (2026-10-02, dal `sk-train-p01`).
 * TRAIN-MIMARI-NOTU §3.6 · §7 · DERSLER KARAR 3, 5, 6, 7, 9, 10, 34.
 *
 * Vektör = pilot sayfasının KENDİ fonksiyonu başsız Chrome'da gerçek Binance
 * mumlarıyla çağrıldı (`tests/sk/train/vektorler/{p01,p05}.json`; pilot dosya
 * özetleri vektörde). ATR: kalıp Wilder (KARAR 34); pilotun SMA'sı vektörde
 * ayrı alan (`atr.sma`, `beklenen.planSma`, `tarama.sma`) — kural değişmez.
 *
 *  S — sabitler pilottan aynen, her biri kayıtlı kaynak izi kodlu
 *  A — ATR: yalnız kapanmış mum, Wilder = vektör; SMA farkı kayıtlı
 *  P — P01 vakaları motor + uç işleyicisi üzerinden: plan, giriş, çıkış kuralı, net cent
 *  F — P01 10 turluk sefer → karne = pilot `stats()` (+ cümle dalı)
 *  T — P05 işaret taraması = pilot `detect()+maybeFlag()` (Wilder) birebir
 *  V — P05 vakaları (hedef/stop/süre/kovalama/bırak/geri/süre doldu) gerçek akışla
 *      (mum mum, karar penceresinde karar) → pilot `close()` kaydı + `hesap()` parası
 *  V2 — "işaretin ötesi" ders metnine göre işaret fiyatından (pilot :425 eşikten; KARAR 10)
 *  K — P05 karnesi = pilot `stats()`
 *  U — uç işleyicileri: Zod gövde, 400/409 kodları, işaret ucu (idempotent, bekleme)
 *  B — sınırlar: kapanmamış mum ATR'ye girmez, mum mum = toplu, biten deneyim
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import {
  BellekTurMotoru,
  TrainHatasi,
  bitenDeneyimMi,
  dolumUcretiP1x,
  type BellekTur,
  type CanliFiyat,
} from '../../src/features/sk-train/kalip.arayuz'
import {
  P01_SABITLERI,
  P05_SABITLERI,
  TP_SL_IZLEME_ARALIGI,
  isaretliP1x,
  kapanmisAtr,
  mumBirlestir,
  p01Karne,
  p05IsaretAra,
  p05IsaretUcu,
  p05Karne,
  tpSlKalibi,
  tpSlKararUcu,
  tpSlTurAcUcu,
  type P05Isareti,
  type P05Kurulum,
  type TpSlUcBaglami,
} from '../../src/features/sk-train/kalip/tp-sl-tur'

type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
const VEK = path.join(__dirname, 'train', 'vektorler')
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const oku = (ad: string): any => JSON.parse(fs.readFileSync(path.join(VEK, ad), 'utf8'))
const P01V = oku('p01.json')
const P05V = oku('p05.json')
const KAYIT = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/kaynak-izi/kayit.json'), 'utf8')) as { kayitlar: Array<{ kod: string }> }

const yakin = (a: number, b: number, bagil = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(bagil * Math.max(1, Math.abs(b)))
const cent = (usd: number) => isaretliP1x(usd)
function hata(f: () => unknown): TrainHatasi {
  try { f() } catch (h) { if (h instanceof TrainHatasi) return h; throw h }
  throw new Error('hata beklenirdi')
}
async function hataAsync(f: () => Promise<unknown>): Promise<TrainHatasi> {
  try { await f() } catch (h) { if (h instanceof TrainHatasi) return h; throw h }
  throw new Error('hata beklenirdi')
}

/** Saati elle sürülen motor + bağlam. */
function kur(sabitler: typeof P01_SABITLERI, dersId: 'P01' | 'P05', hedefTur: number, mumlar15m: Record<string, readonly Mum[]>) {
  let simdi = 0
  let canli: CanliFiyat | null = null
  const motor = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [tpSlKalibi] })
  const sefer = motor.seferAc({ userId: 'u1', dersId, icerikSurumu: 1, baslangicP1x: 1_000_000, hedefTur, sabitler })
  const b: TpSlUcBaglami = { motor, saat: () => simdi, mumlar15m: (s) => mumlar15m[s] ?? [], canli: () => canli }
  return {
    motor, sefer, b,
    saat: (ms: number) => { simdi = ms },
    canli: (c: CanliFiyat | null) => { canli = c },
  }
}

const P01_15M: Mum[] = (P01V.atrMumlari.mumlar as Satir[]).map(mum)

// ─── S ──────────────────────────────────────────────────────────────────────
describe('S · sabitler pilottan aynen, kaynak izi kodlu', () => {
  const kodlar = new Set(KAYIT.kayitlar.map((k) => k.kod))
  it('her sabitin kaynak izi kodu kayıtta var (8 karakter)', () => {
    for (const s of [P01_SABITLERI, P05_SABITLERI]) {
      for (const [ad, v] of Object.entries(s)) {
        expect(v.kaynakIzi).toMatch(/^[A-Z0-9]{8}$/)
        if (!kodlar.has(v.kaynakIzi)) throw new Error(`${ad} → ${v.kaynakIzi} kayıtta yok`)
      }
    }
  })
  it('P01 = pilot kaynağı (FEE :352 · RISK/N/IV :355 · kaydırıcı :92/:94)', () => {
    const p = P01V.pilotSabitleri
    expect(P01_SABITLERI.FEE!.deger).toBe(p.FEE.deger.FEE)
    expect(P01_SABITLERI.RISK!.deger).toBe(p.RISK_N_IV.deger.RISK)
    expect(P01_SABITLERI.N!.deger).toBe(p.RISK_N_IV.deger.N)
    expect(P01_SABITLERI.IV!.deger).toBe(p.RISK_N_IV.deger.IV)
    for (const k of [p.tp, p.sl]) {
      expect(P01_SABITLERI.TP_SL_MIN!.deger).toBe(k.min)
      expect(P01_SABITLERI.TP_SL_MAX!.deger).toBe(k.max)
      expect(P01_SABITLERI.TP_SL_ADIM!.deger).toBe(k.step)
      expect(P01_SABITLERI.TP_SL_VARSAYILAN!.deger).toBe(k.value)
    }
  })
  it('P05 = pilot kaynağı (:293 · :314 · :316-317 · :319 · :374 · :447)', () => {
    const p = P05V.pilotSabitleri
    expect(P05_SABITLERI.FEE!.deger).toBe(p.FEE.deger.FEE)
    expect(P05_SABITLERI.SYMS!.deger).toBe(p.SYMS.deger.SYMS.join(','))
    expect(P05_SABITLERI.IV!.deger).toBe(p.IV.deger.IV)
    for (const ad of ['WIN', 'ATRN', 'FLAG_MS', 'ROUND_MS', 'SIZE', 'NEED', 'SERIES', 'COOL', 'START_BAL']) {
      expect([ad, P05_SABITLERI[ad]!.deger]).toEqual([ad, p.temel.deger[ad]])
    }
    expect(P05_SABITLERI.TH!.deger).toBe(p.TH.deger.TH)
    expect(P05_SABITLERI.CHASE!.deger).toBe(p.CHASE.deger.CHASE)
    expect(P05_SABITLERI.YENIDEN_KURMA!.deger).toBe(p.yenidenKurma.deger)
  })
  it('kalıp ATR yalnız atr.ts (Wilder) — kalıpta başka ATR yok', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/features/sk-train/kalip/tp-sl-tur.ts'), 'utf8')
    expect(src).toMatch(/from '\.\.\/atr'/)
    expect(src).not.toMatch(/trueRange|Math\.max\(\s*c\.h\s*-\s*c\.l/)
  })
})

// ─── A ──────────────────────────────────────────────────────────────────────
describe('A · ATR: kapanmış 15m mumdan Wilder; pilot SMA ayrı alan', () => {
  it('her P01 vakasında Wilder = vektör; SMA farkı kayıtlı ve sıfır değil', () => {
    for (const v of [...P01V.vakalar, ...P01V.sefer.turVakalari]) {
      const o = kapanmisAtr(P01_15M, v.giris.zamanMs, 14)!
      yakin(o.atr, v.atr.wilder)
      expect(o.mumSayisi).toBe(v.atr.mumSayisi)
      expect(o.sonMumMs).toBe(v.atr.sonMumMs)
      expect(Math.abs(v.atr.fark)).toBeGreaterThan(0)
      yakin(v.atr.fark, v.atr.wilder - v.atr.sma)
    }
  })
})

// ─── P ──────────────────────────────────────────────────────────────────────
/** Bir P01 vakasını uç işleyicisi + motor üzerinden oynat. */
async function p01Oyna(v: any, k = kur(P01_SABITLERI, 'P01', 10, { BTCUSDT: P01_15M }), tekTek = false): Promise<BellekTur> {
  k.saat(v.giris.zamanMs + 400)
  k.canli({ sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs })
  const tur = await tpSlTurAcUcu(k.b, k.sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: v.a, slAtr: v.b } }, `idem-${v.ad}`)
  const besl = (v.besleme as Satir[]).map(mum)
  if (tekTek) {
    for (const m of besl) { k.saat(m.closeTime + 5_000); k.motor.mumlariIsle(tur.id, [m]) }
  } else {
    k.saat(besl[besl.length - 1]!.closeTime + 5_000)
    k.motor.mumlariIsle(tur.id, besl)
  }
  return k.motor.turlar.get(tur.id)!
}

describe('P · P01 vakaları (pilot plan/settle, gerçek mum)', () => {
  for (const v of P01V.vakalar) {
    it(`${v.ad} — ${v.aciklama}`, async () => {
      const t = await p01Oyna(v)
      const pl = v.beklenen.plan
      const d = t.durumVerisi as { tp: number; sl: number; adet: number; giris: number }
      yakin(d.tp, pl.tp)
      yakin(d.sl, pl.sl)
      yakin(d.adet, pl.qty)
      expect(t.aralik).toBe(TP_SL_IZLEME_ARALIGI)
      expect(t.dolumlar[0]).toMatchObject({ yon: 'BUY', fiyat: v.giris.fiyat, kaynak: 'canli-1s', ucretP1x: cent(0.001 * pl.qty * pl.entry) })
      // pilot SMA ile plan farklı (KARAR 34 tek istisna; kural aynı)
      expect(v.beklenen.planSma.tp).not.toBeCloseTo(pl.tp, 6)
      const c = v.beklenen.cikis
      if (!c) {
        expect(t.durum).toBe('ACIK')
        expect(t.dolumlar).toHaveLength(1)
        return
      }
      expect(t.durum).toBe('KAPANDI')
      expect(t.kapatan).toBe('SUNUCU')
      const s = t.sonuc!
      expect({ neden: s.cikisNedeni, fiyat: s.cikis, kural: s.cikisFiyatiKurali, mum: s.cikisMumMs, belirsiz: s.belirsiz }).toEqual({
        neden: c.neden, fiyat: c.fiyat, kural: c.kural, mum: c.mum, belirsiz: c.belirsiz,
      })
      expect(s.yaklasik).toBe(c.yaklasik)
      const kap = v.beklenen.kapanis
      expect(t.netP1x).toBe(cent(kap.net))
      if (c.neden === 'SL' && c.kural !== 'acilis-bosluk') expect(t.netP1x).toBe(-10_000) // stop'ta tam RISK (UCVGN0WK)
      const cikisUcreti = cent(0.001 * pl.qty * c.fiyat)
      expect(t.dolumlar[1]).toMatchObject({ yon: 'SELL', fiyat: c.fiyat, ucretP1x: cikisUcreti })
      expect(t.ucretP1x).toBe(t.dolumlar[0]!.ucretP1x + cikisUcreti)
      expect(s.brutP1x).toBe(t.netP1x! + t.ucretP1x)
      expect(Math.abs((s.brutP1x as number) - cent(kap.gross))).toBeLessThanOrEqual(1) // brüt: ≤ 1 cent yuvarlama
      expect(s.nTpP1x).toBe(cent(pl.nTp))
      expect(s.nSlP1x).toBe(cent(pl.nSl))
      yakin(s.rrN as number, pl.rrN)
      const be = s.basaBas as { d: number; p: number; x: number }
      yakin(be.d, v.beklenen.basaBas.d)
      yakin(be.x, v.beklenen.basaBas.x)
      expect(bitenDeneyimMi(t)).toBe(true)
    })
  }
  it('KARAR 10 · aynı 15m mumda TP+SL → SL (belirsiz); gerçek sıra ince mumda TP → 15m izleme sahte kayıp üretirdi', () => {
    const v = P01V.vakalar.find((x: any) => x.ad === 'p01-ayni-mum-15m-belirsiz')
    expect(v.beklenen.cikis).toMatchObject({ neden: 'SL', belirsiz: true })
    expect(v.gercekSira.neden).toBe('TP')
  })
  it('TP geldi, net yine eksi (ücret; KARAR 10 — ayar kolaylaştırılmaz)', () => {
    const v = P01V.vakalar.find((x: any) => x.ad === 'p01-giris-mumu-kapanis-kesin')
    expect(v.beklenen.cikis.neden).toBe('TP')
    expect(v.beklenen.kapanis.net).toBeLessThan(0)
  })
})

// ─── F ──────────────────────────────────────────────────────────────────────
describe('F · P01 sefer: 10 tur → karne = pilot stats()', () => {
  it('sefer 10. turda BITTI; karne pilotla aynı; cümle dalı "çoğu kârlı, toplam eksi"', async () => {
    const k = kur(P01_SABITLERI, 'P01', 10, { BTCUSDT: P01_15M })
    const turlar: BellekTur[] = []
    for (const v of P01V.sefer.turVakalari) turlar.push(await p01Oyna(v, k))
    expect(k.sefer.durum).toBe('BITTI')
    expect(k.sefer.bitenTur).toBe(10)
    const ps = P01V.sefer.pilot.stats
    const kr = p01Karne(turlar.map((t) => ({ durum: t.durum, oyuncuKarari: t.oyuncuKarari, netP1x: t.netP1x, sonuc: t.sonuc })))
    expect({ n: kr.n, w: kr.w, l: kr.l, tp: kr.tp, sl: kr.sl }).toEqual({ n: ps.n, w: ps.w, l: ps.l, tp: ps.tp, sl: ps.sl })
    expect(kr.netP1x).toBe(turlar.reduce((a, t) => a + t.netP1x!, 0)) // defter = Σ tur
    expect(Math.abs(kr.netP1x - cent(ps.net))).toBeLessThanOrEqual(5) // tur başı cent yuvarlaması ≤ n/2
    expect(Math.abs(kr.aw! - ps.aw * 100)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(kr.al! - ps.al * 100)).toBeLessThanOrEqual(0.5)
    expect(kr.be!).toBeCloseTo(ps.be, 3)
    expect(kr.hr).toBe(ps.hr)
    yakin(kr.atrAvg!, ps.atrAvg)
    yakin(kr.rrN!, ps.rrN, 1e-6)
    expect(k.sefer.bakiyeP1x).toBe(1_000_000 + kr.netP1x)
    // pilot cümlesi bu sayılardan: w > l ve net < 0
    expect(kr.w > kr.l && kr.netP1x < 0).toBe(true)
    expect(P01V.sefer.pilot.cumle.en[0]).toMatch(/and the total is still negative/)
  })
})

// ─── T ──────────────────────────────────────────────────────────────────────
const P05_15M: Record<string, Mum[]> = Object.fromEntries(
  Object.entries(P05V.degerlendirme.mumlar15m as Record<string, Satir[]>).map(([s, a]) => [s, a.map(mum)]),
)
function taramaYap(kurulumBas: P05Kurulum = {}) {
  let kurulum = kurulumBas
  const out: P05Isareti[] = []
  for (const T of P05V.degerlendirme.anlar as number[]) {
    const mumlar = Object.fromEntries(Object.entries(P05_15M).map(([s, a]) => [s, a.filter((m) => m.openTime < T)]))
    const r = p05IsaretAra(P05_SABITLERI, { mumlar, simdiMs: T + 5_000, kurulum, acikTurVar: false, beklemeBitisMs: 0 })
    kurulum = r.kurulum
    if (r.isaret) out.push(r.isaret)
  }
  return out
}

describe('T · P05 işaret taraması = pilot detect()+maybeFlag() (Wilder)', () => {
  it('3 gün × 96 kapanış × 3 sembol: işaretler birebir; SMA taraması farklı (kayıtlı)', () => {
    const bizim = taramaYap()
    const w = P05V.tarama.wilder as any[]
    expect(bizim).toHaveLength(w.length)
    bizim.forEach((x, i) => {
      const p = w[i]
      expect({ s: x.sembol, d: x.dir, o: x.origin, ot: x.originT, ft: x.flagT, fp: x.flagP, th: x.th }).toEqual({ s: p.sembol, d: p.dir, o: p.origin, ot: p.originT, ft: p.flagT, fp: p.flagP, th: p.th })
      yakin(x.atr, p.atr)
    })
    expect(P05V.tarama.sma.length).not.toBe(w.length)
  })
  it('işaret anı = veri anı (15m kapanışı), worker gecikmesi oyuncuya yazılmaz', () => {
    for (const x of taramaYap()) expect(x.flagT % 900_000).toBe(0)
  })
  it('vaka işaretlerinin başlangıç zirvesi kalıbın ölçümüyle aynı', () => {
    const bizim = taramaYap()
    for (const v of P05V.vakalar.filter((x: any) => x.isaretKaynagi === 'tarama')) {
      const x = bizim.find((i) => i.flagT === v.isaret.flagT && i.sembol === v.isaret.sembol)!
      expect(x.zirve).toBe(v.zirveBaslangic)
    }
  })
  it('açık tur ya da bekleme varken işaret yok; kurulum yine güncellenir', () => {
    const ilk = (P05V.tarama.wilder as any[])[0]
    const mumlar = Object.fromEntries(Object.entries(P05_15M).map(([s, a]) => [s, a.filter((m) => m.openTime < ilk.flagT)]))
    const g = { mumlar, simdiMs: ilk.flagT + 5_000, kurulum: {} }
    expect(p05IsaretAra(P05_SABITLERI, { ...g, acikTurVar: false, beklemeBitisMs: 0 }).isaret).not.toBeNull()
    expect(p05IsaretAra(P05_SABITLERI, { ...g, acikTurVar: true, beklemeBitisMs: 0 }).isaret).toBeNull()
    expect(p05IsaretAra(P05_SABITLERI, { ...g, acikTurVar: false, beklemeBitisMs: ilk.flagT + 6_000 }).isaret).toBeNull()
    // kurulumdan düşmüş sembol yeniden işaret vermez (0,75×eşiğin altına inmeden)
    expect(p05IsaretAra(P05_SABITLERI, { ...g, kurulum: { [ilk.sembol]: false }, acikTurVar: false, beklemeBitisMs: 0 }).isaret?.sembol).not.toBe(ilk.sembol)
  })
})

// ─── V ──────────────────────────────────────────────────────────────────────
/** P05 vakası gerçek akışla: işaret ucu (BEKLIYOR) → karar anına dek mum mum → karar → kalan mumlar mum mum. */
async function p05Oyna(v: any, k = kur(P05_SABITLERI, 'P05', 5, {})): Promise<BellekTur> {
  const is = { ...v.isaret, zirve: v.zirveBaslangic }
  delete is.olcum
  k.saat(is.flagT + 5_000)
  k.canli({ sembol: is.sembol, fiyat: is.flagP, zamanMs: is.flagT + 4_000 })
  const tur = k.motor.turAc({ seferId: k.sefer.id, kalip: 'tp-sl-tur', karar: { ders: 'P05', isaret: is }, canli: { sembol: is.sembol, fiyat: is.flagP, zamanMs: is.flagT + 4_000 }, idemKey: `p05-${v.ad}`, oyuncuKarari: false })
  expect(tur.durum).toBe('BEKLIYOR')
  expect(tur.oyuncuKarari).toBe(false)
  const besl = (v.besleme as Satir[]).map(mum)
  const decT: number | null = v.karar ? v.karar.decT : null
  for (const m of besl.filter((x) => decT === null || x.closeTime < decT)) { k.saat(m.closeTime + 5_000); k.motor.mumlariIsle(tur.id, [m]) }
  if (v.karar) {
    expect(k.motor.turlar.get(tur.id)!.durum).toBe('BEKLIYOR')
    k.saat(decT!)
    k.canli({ sembol: is.sembol, fiyat: v.karar.decP, zamanMs: decT! })
    await tpSlKararUcu(k.b, tur.id, { karar: { secim: v.karar.secim } })
    for (const m of besl.filter((x) => x.closeTime >= decT!)) { k.saat(m.closeTime + 5_000); k.motor.mumlariIsle(tur.id, [m]) }
  }
  return k.motor.turlar.get(tur.id)!
}

describe('V · P05 vakaları = pilot close() kaydı + hesap() parası', () => {
  const ALANLAR = ['peak', 'flagPct', 'pct', 'delayS', 'delayC', 'stopATR', 'pastATR', 'R', 'after', 'endATR', 'exitP', 'exitT', 'decP', 'decT'] as const
  for (const v of P05V.vakalar) {
    it(`${v.ad} — ${v.beklenen.olay}${v.karar ? ` (${v.karar.secim}, +${(v.karar.decT - v.isaret.flagT) / 1000} sn)` : ' (karar yok)'}`, async () => {
      const t = await p05Oyna(v)
      const r = v.beklenen.kayitMetin // pilot close() kaydı; pastATR ders metnine göre (aşağıdaki test)
      const s = t.sonuc!
      expect(s.mode).toBe(r.mode)
      expect(s.reason).toBe(r.reason)
      for (const a of ALANLAR) {
        if (r[a] === undefined || r[a] === null) { expect([a, s[a] ?? null]).toEqual([a, r[a] ?? null]); continue }
        expect(typeof s[a]).toBe('number')
        yakin(s[a] as number, r[a])
      }
      if (r.mode === 'missed') {
        expect(t.durum).toBe('KACIRILDI_GECERLI')
        expect(t.oyuncuKarari).toBe(false)
        expect(bitenDeneyimMi(t)).toBe(false) // karar yok → seriye/ödüle sayılmaz
        expect(t.netP1x).toBeNull()
        return
      }
      expect(t.durum).toBe('KAPANDI')
      expect(t.oyuncuKarari).toBe(true)
      expect(bitenDeneyimMi(t)).toBe(true)
      if (r.mode === 'pass') {
        expect(t.netP1x).toBe(0)
        expect(t.dolumlar).toHaveLength(0)
        return
      }
      expect(t.netP1x).toBe(cent(r.pnl))
      expect(s.riskP1x).toBe(cent(r.risk))
      if (r.reason === 'stop') yakin(s.R as number, -1)
      const giris = t.dolumlar[0]!
      expect(giris).toMatchObject({ yon: r.dir > 0 ? 'BUY' : 'SELL', fiyat: r.decP, ucretP1x: cent(0.001 * r.qty * r.decP), kaynak: 'canli-1s' })
      expect(t.dolumlar[1]).toMatchObject({ yon: r.dir > 0 ? 'SELL' : 'BUY', fiyat: r.exitP, ucretP1x: cent(0.001 * r.qty * r.exitP) })
      yakin((s.basaBas as { d: number }).d, v.beklenen.basaBas.d)
    })
  }
})

describe('V2 · "işaretin ötesi" ders metnine göre: işaret FİYATINDAN (pilot :425 eşikten ölçer)', () => {
  it('ders JSON (TS-3 P05): "entry < 0.5×ATR past the flag" → pastATR = yön × (giriş − işaret fiyatı) ÷ ATR, alt sınır 0', async () => {
    for (const v of P05V.vakalar.filter((x: any) => x.karar?.secim === 'gir')) {
      const t = await p05Oyna(v)
      const is = v.isaret
      const beklenen = Math.max(0, (is.dir * (v.karar.decP - is.flagP)) / is.atr)
      yakin(t.sonuc!.pastATR as number, beklenen)
      expect(t.sonuc!.chase).toBe(beklenen >= 0.5)
      yakin(v.beklenen.kayit.pastATR, Math.max(0, v.beklenen.kayit.stopATR - is.th)) // pilotun tanımı: eşikten
    }
  })
  it('fark gerçek: mum kapanışında 5,94×ATR’de doğan işarete 20 sn’de giren oyuncu pilotta 3,93×ATR "kovalama", metinde 0,50×ATR "yakın"', async () => {
    const v = P05V.vakalar.find((x: any) => x.ad === 'p05-stop')
    const oran = Math.abs(v.isaret.flagP - v.isaret.origin) / v.isaret.atr
    expect(oran).toBeGreaterThan(5.9)
    expect(v.beklenen.kayit.pastATR).toBeGreaterThan(3.9)
    const t = await p05Oyna(v)
    expect(t.sonuc!.pastATR as number).toBeLessThan(0.5)
    expect(t.sonuc!.chase).toBe(false)
  })
})

// ─── K ──────────────────────────────────────────────────────────────────────
describe('K · P05 karnesi = pilot stats()', () => {
  it('girişler: sayı, gecikme, kovalama ayrımı, R, ücret/risk', async () => {
    const turlar: BellekTur[] = []
    for (const ad of P05V.karne.turlar as string[]) turlar.push(await p05Oyna(P05V.vakalar.find((x: any) => x.ad === ad)))
    const ps = P05V.karne.metin.stats // pilot stats(); kayıtlarda pastATR ders metnine göre
    expect(P05V.karne.pilot.stats.early.n).not.toBe(ps.early.n) // pilotun eşik tanımı grupları değiştirirdi
    const kr = p05Karne(P05_SABITLERI, turlar.map((t) => ({ durum: t.durum, oyuncuKarari: t.oyuncuKarari, netP1x: t.netP1x, sonuc: t.sonuc })))
    expect(kr.n).toBe(ps.n)
    yakin(kr.past!, ps.past)
    yakin(kr.delay!, ps.delay)
    yakin(kr.stop!, ps.stop)
    for (const g of ['early', 'late'] as const) {
      expect({ n: kr[g].n, win: kr[g].win }).toEqual({ n: ps[g].n, win: ps[g].win })
      expect(kr[g].R!).toBeCloseTo(ps[g].R, 3)
      yakin(kr[g].stop!, ps[g].stop)
    }
    expect(Math.abs(kr.netP1x - cent(ps.net))).toBeLessThanOrEqual(2)
    expect(Math.abs(kr.ucretP1x - cent(ps.fee))).toBeLessThanOrEqual(kr.n)
    expect(kr.feeR!).toBeCloseTo(ps.feeR, 3)
    expect(kr.cumleHazir).toBe(ps.n >= 3)
  })
})

// ─── U ──────────────────────────────────────────────────────────────────────
describe('U · uç işleyicileri (Zod gövde, 400/409)', () => {
  const v = P01V.vakalar[0]
  const hazir = () => {
    const k = kur(P01_SABITLERI, 'P01', 10, { BTCUSDT: P01_15M })
    k.saat(v.giris.zamanMs + 400)
    k.canli({ sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs })
    return k
  }
  const ac = (k: ReturnType<typeof hazir>, govde: unknown, idem = 'i1') => hataAsync(() => tpSlTurAcUcu(k.b, k.sefer.id, govde, idem))

  it('istemci ATR gönderemez · ızgara dışı · aralık dışı · yanlış kalıp → 400 INVALID_DECISION', async () => {
    const k = hazir()
    for (const govde of [
      { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1, atr: 1 } },
      { kalip: 'tp-sl-tur', karar: { tpAtr: 0.6, slAtr: 1 } },
      { kalip: 'tp-sl-tur', karar: { tpAtr: 3.25, slAtr: 1 } },
      { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 0.25 } },
      { kalip: 'cagri', karar: { tpAtr: 1, slAtr: 1 } },
      { kalip: 'tp-sl-tur', karar: { tpAtr: '1', slAtr: 1 } },
      { karar: { tpAtr: 1, slAtr: 1 } },
    ]) {
      const h = await ac(k, govde)
      expect([h.kod, h.http]).toEqual(['INVALID_DECISION', 400])
    }
    expect(k.motor.turlar.size).toBe(0)
  })
  it('kaydırıcının iki ucu ve adımları kabul (0,5 … 3, adım 0,25)', async () => {
    const k = hazir()
    let i = 0
    for (const x of [0.5, 0.75, 1, 2.25, 3]) {
      const t = await tpSlTurAcUcu(k.b, k.sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: x, slAtr: 3.5 - x } }, `u${i++}`)
      expect(t.durum).toBe('ACIK')
    }
  })
  it('ATR ölçülemiyorsa (kapanmış mum < 15) ya da canlı fiyat bayatsa → 409 MARKET_OFFLINE', async () => {
    const k = kur(P01_SABITLERI, 'P01', 10, { BTCUSDT: P01_15M.filter((m) => m.closeTime < v.giris.zamanMs).slice(-14) })
    k.saat(v.giris.zamanMs + 400)
    k.canli({ sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs })
    expect((await hataAsync(() => tpSlTurAcUcu(k.b, k.sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, 'a'))).kod).toBe('MARKET_OFFLINE')
    const k2 = hazir()
    k2.canli({ sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs - TAZE_MS })
    const h = await ac(k2, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } })
    expect([h.kod, h.http]).toEqual(['MARKET_OFFLINE', 409])
    k2.canli({ sembol: 'ETHUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs })
    expect((await ac(k2, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } })).kod).toBe('MARKET_OFFLINE')
    expect(k2.motor.turlar.size).toBe(0)
  })
  it('P01 turunda tur içi karar yok (bilet kilitli) → 400; P05 seferinde istekle tur açılmaz → 400', async () => {
    const k = hazir()
    const t = await tpSlTurAcUcu(k.b, k.sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, 'x')
    expect((await hataAsync(() => tpSlKararUcu(k.b, t.id, { karar: { secim: 'gir' } }))).kod).toBe('INVALID_DECISION')
    const k5 = kur(P05_SABITLERI, 'P05', 5, {})
    expect((await hataAsync(() => tpSlTurAcUcu(k5.b, k5.sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }, 'y'))).kod).toBe('INVALID_DECISION')
  })
  it('P05 karar penceresi: 15:00 sonra · fiyat başlangıçta · ikinci karar → 409 WINDOW_CLOSED; geçersiz seçim → 400', async () => {
    const vk = P05V.vakalar.find((x: any) => x.ad === 'p05-target')
    const k = kur(P05_SABITLERI, 'P05', 5, {})
    const is = { ...vk.isaret, zirve: vk.zirveBaslangic }
    delete is.olcum
    k.saat(is.flagT + 5_000)
    const c0 = { sembol: is.sembol, fiyat: is.flagP, zamanMs: is.flagT + 4_000 }
    const tur = k.motor.turAc({ seferId: k.sefer.id, kalip: 'tp-sl-tur', karar: { ders: 'P05', isaret: is }, canli: c0, idemKey: 'w', oyuncuKarari: false })
    const karar = (secim: unknown, ms: number, fiyat: number) => {
      k.saat(ms)
      k.canli({ sembol: is.sembol, fiyat, zamanMs: ms })
      return hataAsync(() => tpSlKararUcu(k.b, tur.id, { karar: { secim } }))
    }
    expect((await karar('al', is.flagT + 60_000, is.flagP)).kod).toBe('INVALID_DECISION')
    const geri = await karar('gir', is.flagT + 60_000, is.origin)
    expect([geri.kod, geri.ayrinti]).toEqual(['WINDOW_CLOSED', { neden: 'back' }])
    const gec = await karar('gir', is.flagT + 900_000, is.flagP)
    expect([gec.kod, gec.http, gec.ayrinti]).toEqual(['WINDOW_CLOSED', 409, { neden: 'expired' }])
    k.saat(is.flagT + 899_000)
    k.canli({ sembol: is.sembol, fiyat: is.flagP, zamanMs: is.flagT + 899_000 })
    await tpSlKararUcu(k.b, tur.id, { karar: { secim: 'gir' } }) // sınır: 14:59 içeride
    expect((await karar('birak', is.flagT + 899_500, is.flagP)).kod).toBe('WINDOW_CLOSED')
  })
  it('işaret ucu: BEKLIYOR tur (oyuncuKarari false), aynı işaret ikinci kez açılmaz, açık turda yeni işaret yok', async () => {
    const ilk = (P05V.tarama.wilder as any[])[0]
    const mumlar = Object.fromEntries(Object.entries(P05_15M).map(([s, a]) => [s, a.filter((m) => m.openTime < ilk.flagT)]))
    const k = kur(P05_SABITLERI, 'P05', 5, mumlar)
    k.saat(ilk.flagT + 5_000)
    k.canli({ sembol: ilk.sembol, fiyat: ilk.flagP, zamanMs: ilk.flagT + 4_000 })
    const r1 = await p05IsaretUcu(k.b, k.sefer.id, {})
    expect(r1.tur).toMatchObject({ durum: 'BEKLIYOR', oyuncuKarari: false, sembol: ilk.sembol, kararAniMs: null, idemKey: `p05:${k.sefer.id}:${ilk.sembol}:${ilk.flagT}` })
    expect(r1.kurulum[ilk.sembol]).toBe(false)
    const r2 = await p05IsaretUcu(k.b, k.sefer.id, {})
    expect(r2.tur).toBeNull() // açık tur var
    expect(k.motor.turlar.size).toBe(1)
    // canlı fiyat bayatsa işaret turu açılmaz (OFFLINE)
    const k2 = kur(P05_SABITLERI, 'P05', 5, mumlar)
    k2.saat(ilk.flagT + 5_000)
    k2.canli(null)
    expect((await hataAsync(() => p05IsaretUcu(k2.b, k2.sefer.id, {}))).kod).toBe('MARKET_OFFLINE')
  })
  it('bekleme (COOL 15:00): kapanan turun bitişinden 15:00 geçmeden işaret yok, geçince var', async () => {
    const vk = P05V.vakalar.find((x: any) => x.ad === 'p05-expired')
    const ilk = (P05V.tarama.wilder as any[])[0]
    const mumlar = Object.fromEntries(Object.entries(P05_15M).map(([s, a]) => [s, a.filter((m) => m.openTime < ilk.flagT)]))
    const k = kur(P05_SABITLERI, 'P05', 5, mumlar)
    const t = await p05Oyna(vk, k)
    expect(t.durum).toBe('KACIRILDI_GECERLI')
    const bitis = t.sonuc!.exitT as number
    const dene = (ms: number) => {
      k.saat(ms)
      k.canli({ sembol: ilk.sembol, fiyat: ilk.flagP, zamanMs: ms - 1_000 })
      return p05IsaretUcu(k.b, k.sefer.id, {})
    }
    expect((await dene(bitis + 899_000)).tur).toBeNull()
    expect((await dene(bitis + 900_000)).tur).toMatchObject({ durum: 'BEKLIYOR', sembol: ilk.sembol })
  })
})

// ─── B ──────────────────────────────────────────────────────────────────────
describe('B · sınırlar', () => {
  it('kapanmamış mum ATR\'ye girmez (oluşan mum eklense de ATR aynı)', () => {
    const v = P01V.vakalar[0]
    const T = v.giris.zamanMs
    const kapali = P01_15M.filter((m) => m.closeTime < T)
    const olusan = P01_15M.find((m) => m.openTime <= T && m.closeTime >= T)!
    expect(olusan).toBeDefined()
    expect(kapanmisAtr([...kapali, olusan], T, 14)!.atr).toBe(kapanmisAtr(kapali, T, 14)!.atr)
    yakin(kapanmisAtr([...kapali, olusan], T, 14)!.atr, v.atr.wilder)
  })
  it('mum mum besleme = toplu besleme (worker dakikada bir verir)', async () => {
    for (const v of P01V.vakalar.filter((x: any) => x.beklenen.cikis)) {
      const a = await p01Oyna(v)
      const b = await p01Oyna(v, undefined, true)
      expect([v.ad, b.durum, b.netP1x, b.sonuc?.cikis, b.sonuc?.cikisFiyatiKurali]).toEqual([v.ad, a.durum, a.netP1x, a.sonuc?.cikis, a.sonuc?.cikisFiyatiKurali])
    }
  })
  it('mumBirlestir: 1m mumlardan oluşan 15m = gerçek 15m (aynı OHLC)', () => {
    const v = P01V.vakalar.find((x: any) => x.ad === 'p01-sl-1x1x-tam-risk')
    const birler = (v.besleme as Satir[]).map(mum)
    const bas = Math.ceil(birler[0]!.openTime / 900_000) * 900_000
    const on5 = birler.filter((m) => m.openTime >= bas && m.openTime < bas + 900_000)
    if (on5.length < 15) return
    const g = P01_15M.find((m) => m.openTime === bas)!
    expect(mumBirlestir(on5, bas, 900_000)).toMatchObject({ openTime: g.openTime, open: g.open, high: g.high, low: g.low, close: g.close, closeTime: g.closeTime })
  })
  it('kapanmış tur değişmez (terminal no-op) ve aynı idemKey ikinci turu açmaz', async () => {
    const v = P01V.vakalar.find((x: any) => x.ad === 'p01-tp-1x1x')
    const k = kur(P01_SABITLERI, 'P01', 10, { BTCUSDT: P01_15M })
    const t = await p01Oyna(v, k)
    const once = JSON.stringify(t.sonuc)
    k.motor.mumlariIsle(t.id, P01_15M.filter((m) => m.openTime > t.sonIslenenMumMs!).slice(0, 5))
    expect(JSON.stringify(k.motor.turlar.get(t.id)!.sonuc)).toBe(once)
    k.saat(v.giris.zamanMs + 400)
    const t2 = await tpSlTurAcUcu(k.b, k.sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 2, slAtr: 2 } }, `idem-${v.ad}`)
    expect(t2.id).toBe(t.id)
  })
  it('VOID: veri yoksa kayıt kalır, net/seri yok', async () => {
    const v = P01V.vakalar.find((x: any) => x.ad === 'p01-acik-kalir-3x3x')
    const k = kur(P01_SABITLERI, 'P01', 10, { BTCUSDT: P01_15M })
    const t = await p01Oyna(v, k)
    expect(t.durum).toBe('ACIK')
    const vo = k.motor.voidEt(t.id, 'market data unavailable')
    expect([vo.durum, vo.netP1x, bitenDeneyimMi(vo), k.sefer.bitenTur]).toEqual(['VOID', null, false, 0])
  })
  it('dolum ücreti her dolumda ayrı (KARAR 3) — dolumUcretiP1x ile aynı', async () => {
    const v = P01V.vakalar.find((x: any) => x.ad === 'p01-tp-1x1x')
    const t = await p01Oyna(v)
    for (const d of t.dolumlar) expect(d.ucretP1x).toBe(dolumUcretiP1x(d.fiyat, d.adet, 0.001))
  })
})
