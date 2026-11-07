/**
 * TRAIN · KALIP `itki` — P16 · T106 «Impulse: four paths / İtki: dört yol» (S-P16-2, 2026-11-07)
 * `P16-PLAN-2026-11-06.md` §3 «Kural» · kabul S-P16-2; d1 E1 (yol a: `hedefTur` null + `seferTamamMi`), K2 · K3 · K4 · K5.
 *
 * Kural pilottan birebir (`icerik/pilotlar/P16-T106-itki-dort-yol.html`, salt okur):
 *   watr     :414  → `wilderAtr` (atr.ts, aynı formül) TAM `ATR_LOOK` dilimi (itki mumu hariç)
 *   measure  :422  → `itkiOlc`     ATR + hacim ort. ÖNCEKİ mumlardan; pencerede delik → null (atmaz, K3 b)
 *   isImpulse:430  → `itkiMi`      yön ≠ 0 ∧ aralık/ATR ≥ RANGE_K ∧ hacim/ort > VOL_K ∧ gövde/aralık ≥ BODY_MIN
 *   classify :434  → `itkiSinifi`  j = 1…M ZAMANLA (itki mumu + j·IV), yalnız kapanış: başarısız önce, devam sonra;
 *                                   j=1 devam DOGRUDAN · önce gövdeye inen kapanış GERI_TEST · yoksa DINLENME · M'de yok KARARSIZ
 *   lazy     :640  → `tembelOlcut`  puanlanan kartlarda en sık yol (eşitlikte DOGRUDAN→GERI_TEST→DINLENME→BASARISIZ)
 *   recalc   :477  → `piyasaYollari` penceredeki HER itki (çağrısız da), aynı kural; deliği içeren itki düşer (K3 c)
 *
 * Dolum YOK (pozisyon yok, ücret yok): KAPANDI kart `netP1x` 0 (K5). Seçimsiz → `YOK` (puanlanır, turda sayılmaz,
 * KACIRILDI_GECERLI). KARARSIZ sayılır (yer alır), puanlanmaz. VOID `offline` (karar penceresinde kopuş) · `nodata`.
 *
 * ⚠ SAF: DB / Redis / ağ / saat yok.
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { KLINE_ARALIK_MS } from '../../market/klines.schema'
import { wilderAtr } from '../atr'
import {
  TERMINAL_TUR_DURUMLARI,
  TrainHatasi,
  sayiSabiti,
  type BellekTurMotoru,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAdimi,
  type TrainKalibi,
  type TrainTurDurumu,
  type TurGorunumu,
} from '../kalip.arayuz'
import { ITKI_YOLLARI, ItkiKarariSemasi, type ItkiGorunurDurum, type ItkiKarnesi } from '../train.schema'
import { gecerliTurYeri, turTamamMi, yerleriCoz, type TurYeri } from '../tur.atama'

export type ItkiYolu = (typeof ITKI_YOLLARI)[number]
export type ItkiSonucYolu = ItkiYolu | 'KARARSIZ'
export type ItkiSecimi = ItkiYolu | 'YOK'
export type ItkiYonu = 1 | -1

/** Pilotun kaynak izi (C-P16 `EP0VR6DF`: türetilen P16 parametreleri). */
export const ITKI_KURAL_IZI = 'EP0VR6DF'

// ─── Ders sabitleri ─────────────────────────────────────────────────────────

export interface ItkiSabitleri {
  aralik: keyof typeof KLINE_ARALIK_MS
  ivMs: number
  atrN: number
  atrLook: number
  rangeK: number
  volN: number
  volK: number
  bodyMin: number
  m: number
  kararMs: number
  tur: number
  semboller: readonly string[]
  piyasaPenceresi: number
}

function tamsayi(s: DersSabitleri, ad: string, enAz: number): number {
  const v = sayiSabiti(s, ad)
  if (!Number.isInteger(v) || v < enAz) throw new RangeError(`itki: ${ad} ≥ ${enAz} tamsayı olmalı (${v})`)
  return v
}
function metin(s: DersSabitleri, ad: string): string {
  const v = s[ad]
  if (!v || typeof v.deger !== 'string' || !v.deger) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return v.deger
}

/** Ders sabitlerini oku + denetle (eksik/bozuk → RangeError; uydurma sabit yok). */
export function itkiSabitleri(s: DersSabitleri): ItkiSabitleri {
  const aralik = metin(s, 'IV')
  if (!(aralik in KLINE_ARALIK_MS)) throw new RangeError(`itki: IV geçersiz (${aralik})`)
  const oran = (ad: string) => {
    const v = sayiSabiti(s, ad)
    if (!(v > 0)) throw new RangeError(`itki: ${ad} > 0 olmalı (${v})`)
    return v
  }
  const bodyMin = oran('BODY_MIN')
  if (bodyMin > 1) throw new RangeError(`itki: BODY_MIN ≤ 1 olmalı (${bodyMin})`)
  const semboller = metin(s, 'SYMS').split(',')
  if (semboller.some((x) => !/^[A-Z0-9]{2,20}$/.test(x))) throw new RangeError('itki: SYMS bozuk')
  const atrN = tamsayi(s, 'ATR_N', 1)
  const atrLook = tamsayi(s, 'ATR_LOOK', atrN + 1)
  return {
    aralik: aralik as keyof typeof KLINE_ARALIK_MS,
    ivMs: KLINE_ARALIK_MS[aralik as keyof typeof KLINE_ARALIK_MS],
    atrN, atrLook,
    rangeK: oran('RANGE_K'),
    volN: tamsayi(s, 'VOL_N', 1),
    volK: oran('VOL_K'),
    bodyMin,
    m: tamsayi(s, 'M', 2), // S-P16-3 (546 notu, seçenek a): 1 mumluk yol penceresi ders tanımına aykırı (j = 1 hem DOGRUDAN hem son mum)
    kararMs: tamsayi(s, 'CALL_S', 1) * 1000,
    tur: tamsayi(s, 'ROUND', 1),
    semboller,
    piyasaPenceresi: tamsayi(s, 'PIYASA_PENCERESI', 1),
  }
}

// ─── Ölçü + sınıf (pilot measure :422 · classify :434) ──────────────────────

export interface ItkiOlcusu {
  atr: number
  ortHacim: number
  aralikBirim: number
  hacimKati: number
  /** gövde ÷ aralık (0…1). */
  govde: number
  yon: ItkiYonu | 0
}

/**
 * `mumlar[i]`in ölçüsü: ATR = Wilder(ATR_N) `mumlar[i−ATR_LOOK … i−1]` (tam dilim), hacim ort. önceki VOL_N; mumun kendisi dışarıda.
 * Pencerede delik (ardışık açılış farkı ≠ IV), yetersiz geçmiş, aralık 0 ya da ort. hacim 0 → null (ATMAZ).
 */
export function itkiOlc(c: Pick<ItkiSabitleri, 'atrN' | 'atrLook' | 'volN' | 'ivMs'>, mumlar: readonly Mum[], i: number): ItkiOlcusu | null {
  if (i < c.atrLook || i < c.volN || i >= mumlar.length) return null
  for (let j = i - c.atrLook; j < i; j++) if (mumlar[j + 1]!.openTime - mumlar[j]!.openTime !== c.ivMs) return null
  const m = mumlar[i]!
  let atr: number | null
  try {
    atr = wilderAtr(mumlar.slice(i - c.atrLook, i), c.atrN)
  } catch {
    return null
  }
  const ortHacim = mumlar.slice(i - c.volN, i).reduce((s, x) => s + x.volume, 0) / c.volN
  const aralik = m.high - m.low
  if (!atr || !(aralik > 0) || !(ortHacim > 0)) return null
  return {
    atr, ortHacim,
    aralikBirim: aralik / atr,
    hacimKati: m.volume / ortHacim,
    govde: Math.abs(m.close - m.open) / aralik,
    yon: m.close > m.open ? 1 : m.close < m.open ? -1 : 0,
  }
}

export function itkiMi(c: Pick<ItkiSabitleri, 'rangeK' | 'volK' | 'bodyMin'>, o: ItkiOlcusu | null): o is ItkiOlcusu & { yon: ItkiYonu } {
  return !!o && o.yon !== 0 && o.aralikBirim >= c.rangeK && o.hacimKati > c.volK && o.govde >= c.bodyMin
}

export interface ItkiMumu { itkiMumMs: number; yon: ItkiYonu; ust: number; alt: number; kapanis: number }

/**
 * Yol: itki mumundan sonraki j. kapanmış mum = itki + j·IV (ZAMANLA). Mum yoksa `yol` null (`sonraki` = okunan j).
 * Yukarı itki: kapanış < alt → BASARISIZ · kapanış > üst → j=1 DOGRUDAN, önce gövdeye inen (< kapanış) olduysa GERI_TEST,
 * yoksa DINLENME; aşağı ayna. M mumda karar yok → KARARSIZ.
 */
export function itkiSinifi(c: Pick<ItkiSabitleri, 'm' | 'ivMs'>, mumlar: readonly Mum[], e: ItkiMumu): { sonraki: number; yol: ItkiSonucYolu | null; j: number | null } {
  const up = e.yon > 0
  const bul = new Map(mumlar.map((x) => [x.openTime, x]))
  let govdeyeIndi = false
  for (let j = 1; j <= c.m; j++) {
    const x = bul.get(e.itkiMumMs + j * c.ivMs)
    if (!x) return { sonraki: j - 1, yol: null, j: null }
    const devam = up ? x.close > e.ust : x.close < e.alt
    const basarisiz = up ? x.close < e.alt : x.close > e.ust
    if (basarisiz) return { sonraki: j, yol: 'BASARISIZ', j }
    if (devam) return { sonraki: j, yol: j === 1 ? 'DOGRUDAN' : govdeyeIndi ? 'GERI_TEST' : 'DINLENME', j }
    if (up ? x.close < e.kapanis : x.close > e.kapanis) govdeyeIndi = true
  }
  return { sonraki: c.m, yol: 'KARARSIZ', j: c.m } // pilot classify :444 `j: M`
}

/** S-P16-3 (KARAR 61): piyasa yollarının payı (0–1 oran, P10 `isabetOrani` emsali; KARARSIZ/bekleyen paydada değil) + toplam itki — pilot defter :770–773. */
export function piyasaPayi(y: Record<ItkiSonucYolu | 'bekleyen', number>): { pay: Record<ItkiYolu, number | null>; toplam: number } {
  const karar = ITKI_YOLLARI.reduce((s, k) => s + y[k], 0)
  const pay = Object.fromEntries(ITKI_YOLLARI.map((k) => [k, karar > 0 ? y[k] / karar : null])) as Record<ItkiYolu, number | null>
  return { pay, toplam: karar + y.KARARSIZ + y.bekleyen }
}

/** Piyasa itkisi: yol + karar mumu `j` (S-P16-3: pilot son itkiler satırı :725 — yol yok ya da KARARSIZ → null). */
export type PiyasaItkisi = ItkiMumu & { yol: ItkiSonucYolu | null; j: number | null }

/** Piyasanın yolları (pilot recalc :484): penceredeki her itki, aynı kural. Sınıflanırken delik görülen itki DÜŞER (K3 c). */
export function piyasaYollari(c: ItkiSabitleri, mumlar: readonly Mum[]): Record<ItkiSonucYolu | 'bekleyen', number> & { itkiler: PiyasaItkisi[] } {
  const sayac = { DOGRUDAN: 0, GERI_TEST: 0, DINLENME: 0, BASARISIZ: 0, KARARSIZ: 0, bekleyen: 0 }
  const itkiler: PiyasaItkisi[] = []
  const son = mumlar.length ? mumlar[mumlar.length - 1]!.openTime : -1
  for (let i = Math.max(c.atrLook, c.volN); i < mumlar.length; i++) {
    const o = itkiOlc(c, mumlar, i)
    if (!itkiMi(c, o)) continue
    const m = mumlar[i]!
    const e: ItkiMumu = { itkiMumMs: m.openTime, yon: o.yon, ust: m.high, alt: m.low, kapanis: m.close }
    const s = itkiSinifi(c, mumlar, e)
    if (s.yol === null) {
      const eksikMs = e.itkiMumMs + (s.sonraki + 1) * c.ivMs
      if (eksikMs <= son) continue // delik: sonrası var ama bu mum yok → bu itki düşer
      sayac.bekleyen += 1
    } else sayac[s.yol] += 1
    itkiler.push({ ...e, yol: s.yol, j: s.yol === null || s.yol === 'KARARSIZ' ? null : s.j })
  }
  return { ...sayac, itkiler }
}

// ─── Kalıp tipleri ──────────────────────────────────────────────────────────

const pozitif = z.number().finite().positive()
const olcuSemasi = z.object({ aralikBirim: z.number().finite().nonnegative(), hacimKati: z.number().finite().nonnegative(), govdeYuzdesi: z.number().finite().min(0).max(100) }).strict()

/** Tur açılışı (YALNIZ sunucunun p16 işi — `itkiAc`). */
export const ItkiAcilisSemasi = z
  .object({
    sembol: z.string().regex(/^[A-Z0-9]{2,20}$/),
    yon: z.union([z.literal(1), z.literal(-1)]),
    itkiMumMs: z.number().int().nonnegative(),
    ust: pozitif,
    alt: pozitif,
    kapanis: pozitif,
    ol: olcuSemasi,
  })
  .strict()
export type ItkiAcilisi = z.infer<typeof ItkiAcilisSemasi>

export interface ItkiDurumu {
  acildiMs: number
  /** Son karar anı (hariç) = açılıştaki son taze canlı örnek anı + CALL_S (d1 K4). */
  sonKararMs: number
  secim: ItkiSecimi | null
  secimMs: number | null
  /** Okunan kapanmış mum (j). */
  sonraki: number
  /** Şimdiye dek gövdeye inen kapanış oldu mu (GERI_TEST ↔ DINLENME; mumlar tikler arası artımlı işlenir). */
  govdeyeIndi: boolean
  turYeri?: TurYeri | null
}

export function itkiSayildiMi(dv: Pick<ItkiDurumu, 'secim'>): boolean {
  return dv.secim !== null && dv.secim !== 'YOK'
}

function acilisiDogrula(s: DersSabitleri, ham: unknown): ItkiAcilisi {
  const c = itkiSabitleri(s)
  const p = ItkiAcilisSemasi.safeParse(ham)
  if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid impulse call', { sorunlar: p.error.issues.length })
  const k = p.data
  const hata = (neden: string) => new TrainHatasi('INVALID_DECISION', 'Invalid impulse call', { neden })
  if (!c.semboller.includes(k.sembol)) throw hata('sembol')
  if (!(k.ust > k.alt) || k.kapanis > k.ust || k.kapanis < k.alt) throw hata('mum')
  if (k.itkiMumMs % c.ivMs !== 0) throw hata('mum-zamani')
  return k
}

// ─── Kalıp ──────────────────────────────────────────────────────────────────

export const itkiKalibi: TrainKalibi<ItkiAcilisi, ItkiDurumu> = {
  id: 'itki',
  canliFiyatGerekir: true,

  dogrula: acilisiDogrula,

  ac(s, k, canli) {
    const c = itkiSabitleri(s)
    if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale')
    if (canli.sembol !== k.sembol) throw new TrainHatasi('INVALID_DECISION', 'Invalid impulse call', { neden: 'canli-sembol' })
    if (canli.zamanMs < k.itkiMumMs + c.ivMs) throw new TrainHatasi('INVALID_DECISION', 'Impulse candle is not closed', { neden: 'kapanmadi' })
    const durumVerisi: ItkiDurumu = { acildiMs: canli.zamanMs, sonKararMs: canli.zamanMs + c.kararMs, secim: null, secimMs: null, sonraki: 0, govdeyeIndi: false }
    return { durum: 'BEKLIYOR', sembol: k.sembol, aralik: c.aralik, dolumlar: [], durumVerisi }
  },

  kararVer(_s, tur, ham, _canli, simdiMs) {
    const p = ItkiKarariSemasi.safeParse(ham)
    if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision')
    const dv = tur.durumVerisi
    if (tur.durum !== 'BEKLIYOR' || dv.secim !== null) throw new TrainHatasi('WINDOW_CLOSED', 'Call is already decided', { secim: dv.secim })
    if (simdiMs >= dv.sonKararMs) throw new TrainHatasi('WINDOW_CLOSED', 'Decision window closed', { sonKararMs: dv.sonKararMs })
    return { durum: 'ACIK', dolumlar: [], durumVerisi: { ...dv, secim: p.data.yol, secimMs: simdiMs } }
  },

  turYeri: { boyu: (s) => itkiSabitleri(s).tur, sayildiMi: itkiSayildiMi },

  // d1 E1 yol (a): sefer = ROUND yer verilmiş ve hepsi terminal (VOID yer dâhil; P03 kuralı). `hedefTur` null.
  seferTamamMi(turlar, s) {
    const boyu = itkiSabitleri(s).tur
    const yerler = yerleriCoz(turlar, (t) => gecerliTurYeri(t.durumVerisi.turYeri), (t) => itkiSayildiMi(t.durumVerisi), boyu)
    return turTamamMi(turlar.map((t, i) => ({ turYeri: yerler[i]!, terminal: TERMINAL_TUR_DURUMLARI.has(t.durum) })), 1, boyu)
  },

  ilerlet(s, tur, kapanmisMumlar): KalipAdimi<ItkiDurumu> {
    const c = itkiSabitleri(s)
    const k = tur.karar
    const dv: ItkiDurumu = { ...tur.durumVerisi }
    const mumlar = kapanmisMumlar.filter((m) => m.openTime > k.itkiMumMs)
    for (const m of mumlar) if (m.closeTime - m.openTime + 1 !== c.ivMs) throw new RangeError(`itki: ${c.aralik} olmayan mum (${m.openTime})`)
    if (mumlar.length === 0) return { durum: tur.durum, dolumlar: [], durumVerisi: dv }
    // İtkiden sonraki ilk kapanış karar penceresinden sonradır (pencere ≤ 60 sn): seçim yoksa SEÇİLMEDİ.
    if (dv.secim === null) {
      dv.secim = 'YOK'
      dv.secimMs = dv.sonKararMs
    }
    // Pilot classify (:434) ARTIMLI: j. mum = itki + j·IV ZAMANLA; beklenen yerine sonrası geldiyse delik → VOID nodata.
    const up = k.yon > 0
    for (const m of mumlar) {
      const beklenen = k.itkiMumMs + (dv.sonraki + 1) * c.ivMs
      if (m.openTime < beklenen) continue // zaten işlenmiş
      if (m.openTime !== beklenen) {
        return { durum: 'VOID', dolumlar: [], durumVerisi: dv, sonuc: { void: 'nodata', beklenenMumMs: beklenen, gelenMumMs: m.openTime } }
      }
      dv.sonraki += 1
      const basarisiz = up ? m.close < k.alt : m.close > k.ust
      const devam = up ? m.close > k.ust : m.close < k.alt
      if (basarisiz) return bitir(k, dv, 'BASARISIZ', dv.sonraki)
      if (devam) return bitir(k, dv, dv.sonraki === 1 ? 'DOGRUDAN' : dv.govdeyeIndi ? 'GERI_TEST' : 'DINLENME', dv.sonraki)
      if (up ? m.close < k.kapanis : m.close > k.kapanis) dv.govdeyeIndi = true
      if (dv.sonraki >= c.m) return bitir(k, dv, 'KARARSIZ', c.m) // N1: pilot `j: M`
    }
    return { durum: tur.durum, dolumlar: [], durumVerisi: dv }
  },
}

function bitir(k: ItkiAcilisi, dv: ItkiDurumu, yol: ItkiSonucYolu, j: number | null): KalipAdimi<ItkiDurumu> {
  const secim = dv.secim!
  const sayilir = secim !== 'YOK'
  const isabet = yol === 'KARARSIZ' || !sayilir ? null : secim === yol
  const sonuc = {
    sonucTuru: yol, sayilir, yol, secim, isabet, j, yon: k.yon, itkiMumMs: k.itkiMumMs,
    ust: k.ust, alt: k.alt, kapanis: k.kapanis, ol: k.ol, kaynakIzi: ITKI_KURAL_IZI,
  }
  if (!sayilir) return { durum: 'KACIRILDI_GECERLI', dolumlar: [], durumVerisi: dv, sonuc }
  return { durum: 'KAPANDI', dolumlar: [], durumVerisi: dv, sonuc, netP1x: 0 } // K5: dolum yok → 0
}

// ─── Görünür durum · karne ─────────────────────────────────────────────────

export function itkiGorunurDurum(s: DersSabitleri, t: { karar: ItkiAcilisi; durumVerisi: ItkiDurumu; durum: TrainTurDurumu }, kayitBekleniyor = false): ItkiGorunurDurum {
  const k = t.karar
  return {
    sym: k.sembol, yon: k.yon, itkiMumMs: k.itkiMumMs, ol: k.ol, sonKararMs: t.durumVerisi.sonKararMs,
    yol: t.durumVerisi.secim, mumSayisi: Math.min(t.durumVerisi.sonraki, itkiSabitleri(s).m),
    kayitBekleniyor: kayitBekleniyor && !TERMINAL_TUR_DURUMLARI.has(t.durum),
    turYeri: gecerliTurYeri(t.durumVerisi.turYeri) ?? null,
  }
}

const TEMBEL_SIRASI: readonly ItkiYolu[] = ITKI_YOLLARI

/** Tembel ölçüt (pilot lazy :640): puanlanan kartlarda en sık yol; eşitlikte sıra. Puanlanan yoksa null. */
export function tembelOlcut(yollar: readonly ItkiSonucYolu[]): { yol: ItkiYolu; isabet: number } | null {
  const sc = yollar.filter((y): y is ItkiYolu => y !== 'KARARSIZ')
  if (!sc.length) return null
  const n = (y: ItkiYolu) => sc.filter((x) => x === y).length
  const yol = TEMBEL_SIRASI.reduce((a, b) => (n(b) > n(a) ? b : a), TEMBEL_SIRASI[0]!)
  return { yol, isabet: n(yol) }
}

export interface ItkiKarneTuru { durum: TrainTurDurumu; sonuc: Record<string, unknown> | null }

/** Karne (pilot kare 4–5): sayılan kartlar (seçimli); seçim tablosu seçimsizi de gösterir; VOID ayrı. */
export function itkiKarnesi(turlar: readonly ItkiKarneTuru[]): Omit<ItkiKarnesi, 'cumle' | 'puan'> {
  const biten = turlar.filter((t) => t.durum !== 'VOID' && t.sonuc !== null && typeof t.sonuc.yol === 'string').map((t) => t.sonuc!)
  const sayilan = biten.filter((r) => r.sayilir === true)
  const puanlanan = sayilan.filter((r) => r.yol !== 'KARARSIZ')
  const isabet = puanlanan.filter((r) => r.isabet === true).length
  const tembel = tembelOlcut(sayilan.map((r) => r.yol as ItkiSonucYolu))
  const satir = (sec: string) => {
    const a = biten.filter((r) => r.secim === sec)
    return { n: a.length, isabet: a.filter((r) => r.isabet === true).length, iska: a.filter((r) => r.isabet === false).length }
  }
  return {
    puanlanan: puanlanan.length,
    isabet,
    tembel,
    kararsiz: sayilan.filter((r) => r.yol === 'KARARSIZ').length,
    kazandi: tembel ? isabet > tembel.isabet : null,
    sayilan: sayilan.length,
    secim: { DOGRUDAN: satir('DOGRUDAN'), GERI_TEST: satir('GERI_TEST'), DINLENME: satir('DINLENME'), BASARISIZ: satir('BASARISIZ'), YOK: satir('YOK') },
    void: { n: turlar.filter((t) => t.durum === 'VOID').length },
  }
}

// ─── Sunucu: kapı + açılış ─────────────────────────────────────────────────

export interface ItkiTurOzeti { sembol: string; durum: TrainTurDurumu; durumVerisi: ItkiDurumu }

/** Kapı (d1 K6, P03 deseni): tek karar bekleyen çağrı (üç sembol) · sembol meşgul değil · yer verilmiş/sayılan < ROUND. */
export function itkiAcilabilirMi(s: DersSabitleri, turlar: readonly ItkiTurOzeti[], sembol: string, simdiMs: number): boolean {
  const c = itkiSabitleri(s)
  const aktif = turlar.some((t) => t.durum === 'BEKLIYOR' && t.durumVerisi.secim === null && simdiMs < t.durumVerisi.sonKararMs)
  const mesgul = turlar.some((t) => t.sembol === sembol && !TERMINAL_TUR_DURUMLARI.has(t.durum))
  const sayilan = turlar.filter((t) => gecerliTurYeri(t.durumVerisi.turYeri) !== null || itkiSayildiMi(t.durumVerisi)).length
  return !aktif && !mesgul && sayilan < c.tur
}

/** Karar penceresinde kopuş → VOID offline (P03 yüklemi). */
export function itkiKopusVoidEdilirMi(t: { durum: TrainTurDurumu; durumVerisi: ItkiDurumu }, simdiMs: number): boolean {
  return t.durum === 'BEKLIYOR' && t.durumVerisi.secim === null && simdiMs < t.durumVerisi.sonKararMs
}

type TurAcGirdisi = Parameters<BellekTurMotoru['turAc']>[0]

/**
 * Sunucunun p16 işi: verilen kapanmış mumların SONUNCUSU (`ATR_LOOK + 1` dilim) itki mi; kapı açıksa turu açar. İtki değil /
 * delik / kapı kapalı → null. idemKey `p16:<sefer>:<sym>:<itki mumu>` (çift açılış yok).
 */
export function itkiAc<T>(
  motor: { turAc(g: TurAcGirdisi): T },
  g: { seferId: string; sabitler: DersSabitleri; sembol: string; kapanmisMumlar: readonly Mum[]; canli: CanliFiyat; turlar: readonly ItkiTurOzeti[] },
): T | null {
  const c = itkiSabitleri(g.sabitler)
  const i = g.kapanmisMumlar.length - 1
  const o = itkiOlc(c, g.kapanmisMumlar, i)
  if (!itkiMi(c, o)) return null
  if (!itkiAcilabilirMi(g.sabitler, g.turlar, g.sembol, g.canli.zamanMs)) return null
  const m = g.kapanmisMumlar[i]!
  const karar: ItkiAcilisi = {
    sembol: g.sembol, yon: o.yon, itkiMumMs: m.openTime, ust: m.high, alt: m.low, kapanis: m.close,
    ol: { aralikBirim: o.aralikBirim, hacimKati: o.hacimKati, govdeYuzdesi: o.govde * 100 },
  }
  return motor.turAc({ seferId: g.seferId, kalip: 'itki', karar, canli: g.canli, idemKey: `p16:${g.seferId}:${g.sembol}:${m.openTime}`, oyuncuKarari: false })
}

/** POST /sefer/:id/tur (kalip `itki`) — oyuncu çağrı AÇAMAZ. */
export function itkiTurAcIsle(_g: unknown): never {
  throw new TrainHatasi('INVALID_DECISION', 'Impulse calls open on a closed impulse candle, not on request', { kalip: 'itki' })
}

export function itkiIstemciKarari(k: unknown): { yol: ItkiYolu } {
  const p = ItkiKarariSemasi.safeParse(k)
  if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision')
  return p.data
}

/** Tip yardımcısı (kayıt eki ve testler). */
export type ItkiTurGorunumu = TurGorunumu<ItkiAcilisi, ItkiDurumu>
