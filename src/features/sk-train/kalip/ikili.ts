/**
 * TRAIN · KALIP `ikili` — P10 korelasyon: birlikte mi hareket ediyorlar (kavram Y014 · ALGI) · S-P10-2 (2026-11-05)
 * `P10-PLAN-2026-11-05.md` §3 Sözleşme. Kural pilottan BİREBİR (`icerik/pilotlar/P10-Y014-korelasyon.html`
 * :379-:433 · :618-:633; DERSLER KARAR 10 — ders değişmez): `pearson` · `pencere` · `aligned` · `measure` ·
 * `bandOf` · `renderK5` (isabet · tembel · kazandı · ortalama fark · 15 gün uzaklığı).
 *
 * KURAL (sözleşme §3):
 *   pencere .... `pencereMs` = UTC gün sınırı. Her seri için sınırdan önce KAPANMIŞ (closeTime < pencereMs) son NMAX
 *                mum (pilot `pencere`); bugünün açık mumu girmez. Tam NMAX mum, açılışlar iki seride birebir aynı,
 *                son mumun açılışı = pencereMs − IVMS (pilot `aligned`). Tutmazsa o seri «gelmedi».
 *   ölçü ....... r_N = son N kapanışta Pearson (N ∈ PENCERELER); ort = dördünün aritmetik ortalaması (pilot `measure`).
 *                Bir r_N tanımsızsa (sabit seri) ölçüm yok → seri «gelmedi» değil, ölçülemez (null).
 *   bölge ...... ort > +BAND BIRLIKTE · ort < −BAND TERS · arası GEVSEK (tam ±BAND GEVŞEK; pilot `bandOf`).
 *   tahmin ..... tahmin = tahminAdim × STEP, adım ∈ [−STEP_ADIM, STEP_ADIM] tamsayı (STEP_ADIM = 1 / STEP).
 *   isabet ..... bolge(tahmin) = bolge(ort) · fark = |tahmin − ort|.
 *   tembel ..... turun ölçülen tahminlerinde bolge(ort) = BIRLIKTE sayısı · kazandı = isabet > tembel (eşitlik kazanmaz).
 *   tur sonu ... ROUND ÖLÇÜLEN tahmin → KAPANDI. VOID tahmin sayılmaz, tur sürer (KARAR 140).
 *   kaçan seri . seri eksikse tahmin `bekliyor` (deneme 1). DENEME_MS'te bir yeniden deneme; iki deneme arası
 *                ≤ 2 × DENEME_MS ise süre `canliMs`e eklenir (süreç kapalıyken geçen süre sayılmaz). Tavan:
 *                deneme ≥ DENEME_TAVANI ∧ canliMs ≥ TAVAN_MS → tahmin `void` + eksik seri; tur ACIK kalır.
 *
 * Kapı sırası (sözleşme §3, ilk tutan döner): LISTE_DISI → AYNI_COIN → ADIM → BEKLEYEN_VAR → PENCERE_ESKI (409) →
 * TUR_DOLU. `pencereMs` gün sınırına oturmuyorsa da PENCERE_ESKI (S-P10-2 seçimi: istemci önizlemeyi tazeler, ara hâl 6).
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok. Saat çağıran verir (`simdiMs`). Mevcut kalıp dosyalarına dokunulmaz.
 */
import type { Mum } from '../../market/klines.service'
import { z } from 'zod'

import { TERMINAL_TUR_DURUMLARI, TrainHatasi, sayiSabiti, type DersSabitleri, type KalipAcilisi, type KalipAdimi, type TrainKalibi, type TurGorunumu } from '../kalip.arayuz'
import type { IkiliOlcumSemasi } from '../train.schema'
import { sureSabitleri, yarimTurSuresi, type SureSabitDegerleri } from './sure.tavani'

// ─── Sabitler (pilot :379-:389; liste §4 S2; kaynak izi C-P10) ──────────────

/** P10 ders sabitleri — ders JSON'u (C-P10) aynı ad ve değerleri taşır; kalıp yalnız gelen `sabitler`den okur. */
export const IKILI_SABITLERI = {
  IV: '1d', IVMS: 86_400_000, NMAX: 120, PENCERELER: '15,30,90,120', BAND: 0.5, STEP: 0.05, ROUND: 5,
  A_SYMS: 'BTC,ETH,SOL', B_SYMS: 'ETH,SOL,JUP,PAXG', PENCERE_OMRU_GUN: 7,
  DENEME_MS: 30_000, DENEME_TAVANI: 10, TAVAN_MS: 300_000,
} as const

export interface IkiliSabitDegerleri {
  IV: string
  IVMS: number
  NMAX: number
  PENCERELER: number[]
  BAND: number
  STEP: number
  ROUND: number
  A_SYMS: string[]
  B_SYMS: string[]
  PENCERE_OMRU_GUN: number
  DENEME_MS: number
  DENEME_TAVANI: number
  TAVAN_MS: number
}

function metinSabiti(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string' || !s.deger) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return s.deger
}

const liste = (sabitler: DersSabitleri, ad: string) => metinSabiti(sabitler, ad).split(',').map((x) => x.trim())

/** Ders sabitlerini oku (yoksa hata — sabit uydurulmaz). */
export function ikiliSabitleri(sabitler: DersSabitleri): IkiliSabitDegerleri {
  const s = (ad: string) => sayiSabiti(sabitler, ad)
  const d: IkiliSabitDegerleri = {
    IV: metinSabiti(sabitler, 'IV'), IVMS: s('IVMS'), NMAX: s('NMAX'),
    PENCERELER: liste(sabitler, 'PENCERELER').map(Number), BAND: s('BAND'), STEP: s('STEP'), ROUND: s('ROUND'),
    A_SYMS: liste(sabitler, 'A_SYMS'), B_SYMS: liste(sabitler, 'B_SYMS'), PENCERE_OMRU_GUN: s('PENCERE_OMRU_GUN'),
    DENEME_MS: s('DENEME_MS'), DENEME_TAVANI: s('DENEME_TAVANI'), TAVAN_MS: s('TAVAN_MS'),
  }
  for (const ad of ['IVMS', 'NMAX', 'ROUND', 'PENCERE_OMRU_GUN', 'DENEME_MS', 'DENEME_TAVANI', 'TAVAN_MS'] as const) {
    if (!Number.isInteger(d[ad]) || d[ad] < 1) throw new RangeError(`ikili: ${ad} pozitif tamsayı olmalı`)
  }
  // İlk kilit turu açar (`ac` yalnız ACIK döner): tek tahminlik tur açılışta kapanamaz.
  if (d.ROUND < 2) throw new RangeError('ikili: ROUND ≥ 2 olmalı')
  if (!d.PENCERELER.length || d.PENCERELER.some((n) => !Number.isInteger(n) || n < 2 || n > d.NMAX)) {
    throw new RangeError('ikili: PENCERELER 2…NMAX tamsayı listesi olmalı')
  }
  if (Math.max(...d.PENCERELER) !== d.NMAX) throw new RangeError('ikili: NMAX en uzun pencere olmalı (pilot :381)')
  // Ölçüm şeması alanları sabit (`IkiliOlcumSemasi` r15 · r30 · r90 · r120): liste bunlardan sapamaz.
  if (d.PENCERELER.join() !== '15,30,90,120') throw new RangeError('ikili: PENCERELER şemayla aynı olmalı (15,30,90,120)')
  if (!(d.BAND > 0 && d.BAND < 1)) throw new RangeError('ikili: BAND (0, 1) olmalı')
  if (!(d.STEP > 0) || !Number.isInteger(Math.round(1 / d.STEP)) || Math.abs(Math.round(1 / d.STEP) * d.STEP - 1) > 1e-12) {
    throw new RangeError('ikili: STEP 1/tamsayı olmalı (sürgü −1…+1 tam adım)')
  }
  for (const c of [...d.A_SYMS, ...d.B_SYMS]) if (!/^[A-Z0-9]{2,10}$/.test(c) || c.endsWith('USDT')) throw new RangeError(`ikili: coin kodu ${c}`)
  if (!d.A_SYMS.length || !d.B_SYMS.length) throw new RangeError('ikili: coin listesi boş')
  return d
}

/** Süre tavanı sabitleri (P09 EXPIRE d1 kuralı birebir; ortak çekirdek). Ana okuyucu bunları İSTEMEZ. */
export const ikiliSureSabitleri = (sabitler: DersSabitleri): SureSabitDegerleri => sureSabitleri(sabitler, 'ikili')

/** Sürgünün uç adımı: tahmin −1…+1 → adım −1/STEP…+1/STEP (STEP 0,05 → ±20). */
export const adimSiniri = (s: Pick<IkiliSabitDegerleri, 'STEP'>) => Math.round(1 / s.STEP)

/** Coin kodu → Binance sembolü (`USDT` eki yalnız Server'da; P09 grafik `temizle()` dersi). */
export const ikiliSembol = (coin: string) => `${coin}USDT`

// ─── Saf kural ──────────────────────────────────────────────────────────────

export type IkiliBolge = 'BIRLIKTE' | 'GEVSEK' | 'TERS'
export type IkiliOlcum = z.infer<typeof IkiliOlcumSemasi>
export type IkiliEksik = 'a' | 'b' | 'ikisi'

/** Pearson (pilot :414 birebir): n < 2, boy farkı ya da sıfır varyans → null. */
export function pearson(x: readonly number[], y: readonly number[]): number | null {
  const n = x.length
  if (n < 2 || y.length !== n) return null
  let mx = 0
  let my = 0
  for (let i = 0; i < n; i++) {
    mx += x[i]!
    my += y[i]!
  }
  mx /= n
  my /= n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    const dx = x[i]! - mx
    const dy = y[i]! - my
    sxy += dx * dy
    sxx += dx * dx
    syy += dy * dy
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null
}

/** `simdiMs`in içinde olduğu günün UTC sınırı (pencereyi o an açan istemci bu değeri görür). */
export const gunSiniriMs = (s: Pick<IkiliSabitDegerleri, 'IVMS'>, simdiMs: number) => Math.floor(simdiMs / s.IVMS) * s.IVMS

/** Binance isteğinin başlangıcı: pencerenin ilk mumunun açılışı (pencereMs − NMAX × IVMS). */
export const pencereBasiMs = (s: Pick<IkiliSabitDegerleri, 'IVMS' | 'NMAX'>, pencereMs: number) => pencereMs - s.NMAX * s.IVMS

/** Pencere süzgeci TEK yer (pilot `pencere`): sınırdan önce kapanmış mumlar, son NMAX. */
export function pencereMumlari(s: Pick<IkiliSabitDegerleri, 'NMAX'>, mumlar: readonly Mum[], pencereMs: number): Mum[] {
  return mumlar.filter((m) => m.closeTime < pencereMs).slice(-s.NMAX)
}

/** Seri bu pencereye tam mı: NMAX mum, gün aralıklı açılış, son açılış = pencereMs − IVMS. */
export function seriTamMi(s: Pick<IkiliSabitDegerleri, 'NMAX' | 'IVMS'>, seri: readonly Mum[] | null, pencereMs: number): boolean {
  if (!seri || seri.length !== s.NMAX) return false
  if (seri[seri.length - 1]!.openTime !== pencereMs - s.IVMS) return false
  for (let i = 1; i < seri.length; i++) if (seri[i]!.openTime - seri[i - 1]!.openTime !== s.IVMS) return false
  return seri.every((m) => Number.isFinite(m.close) && m.close > 0)
}

/** Hizalama (pilot `aligned`): iki seri tam ve açılışlar birebir aynı. Eksik olan seri adı; ikisi tamsa null. */
export function eksikSeri(
  s: Pick<IkiliSabitDegerleri, 'NMAX' | 'IVMS'>,
  a: readonly Mum[] | null,
  b: readonly Mum[] | null,
  pencereMs: number,
): IkiliEksik | null {
  const at = seriTamMi(s, a, pencereMs)
  const bt = seriTamMi(s, b, pencereMs)
  if (!at && !bt) return 'ikisi'
  if (!at) return 'a'
  if (!bt) return 'b'
  // İkisi de kendi başına tam ve son açılışları aynı: tam ve gün aralıklı olduklarından açılışlar birebir aynıdır.
  for (let i = 0; i < s.NMAX; i++) if (a![i]!.openTime !== b![i]!.openTime) return 'ikisi'
  return null
}

/** Ölçüm (pilot `measure`): hizalı iki seride r_N ve ortalama; bir r_N tanımsızsa null. */
export function olc(s: Pick<IkiliSabitDegerleri, 'PENCERELER'>, a: readonly Mum[], b: readonly Mum[]): IkiliOlcum | null {
  const r: Record<number, number> = {}
  for (const n of s.PENCERELER) {
    const v = pearson(a.slice(-n).map((m) => m.close), b.slice(-n).map((m) => m.close))
    if (v === null) return null
    r[n] = v
  }
  const ort = s.PENCERELER.reduce((t, n) => t + r[n]!, 0) / s.PENCERELER.length
  return { r15: r[15]!, r30: r[30]!, r90: r[90]!, r120: r[120]!, ort }
}

/** Bölge (pilot `bandOf`): > +BAND BIRLIKTE · < −BAND TERS · arası (sınır dahil) GEVSEK. */
export function bolgeOf(s: Pick<IkiliSabitDegerleri, 'BAND'>, v: number): IkiliBolge {
  return v > s.BAND ? 'BIRLIKTE' : v < -s.BAND ? 'TERS' : 'GEVSEK'
}

/** Tahmin = adım × STEP, 1e-9'a yuvarlanır (10 × 0,05 tam 0,5 olsun; bölge sınırı kayan noktadan kaymaz). */
export const tahminDegeri = (s: Pick<IkiliSabitDegerleri, 'STEP'>, adim: number) => Math.round(adim * s.STEP * 1e9) / 1e9

/** Önizleme çizgisi (KARAR 61, istemci bölmez): seri başına ilk kapanış = 100. */
export const normalize = (seri: readonly Mum[]) => seri.map((m) => (m.close / seri[0]!.close) * 100) // pilot :526 işlem sırası (c / c0 × 100), bayt bayt

// ─── Kayıt (tur durumu) ─────────────────────────────────────────────────────

export type IkiliTahminDurumu = 'bekliyor' | 'olculdu' | 'void'

/** Bir tahmin: kilit + kaçan seri sayaçları + sonuç. Alan adları `IkiliGorunurDurumSemasi` ile aynı (ek: sayaçlar). */
export interface IkiliTahmin {
  id: string
  n: number
  a: string
  b: string
  pencereMs: number
  kilitMs: number
  tahminAdim: number
  tahmin: number
  st: IkiliTahminDurumu
  /** Kaçan seri (sözleşme §3): sunucu deneme sayısı, ilk ve son deneme anı, sayılan canlı bekleme. */
  deneme: number
  ilkDenemeMs: number
  sonDenemeMs: number
  canliMs: number
  olcum: IkiliOlcum | null
  /** Ölçüm/VOID anı (gecikmeli olayda kilit anından sonra; anlıkta = kilitMs). */
  sonucMs: number | null
  /** Son denemede gelmeyen seri; `void`da kalıcı. */
  eksikSeri: IkiliEksik | null
  /** Gecikmeli olay (bekliyor → olculdu/void) mı; anlık ölçümde false (zil yok, §4 S10). */
  gecikmeli: boolean
}

export interface IkiliTurDurumu {
  tahminler: IkiliTahmin[]
}

export const olculenler = (t: readonly IkiliTahmin[]) => t.filter((x) => x.st === 'olculdu')
export const bekleyenVar = (t: readonly IkiliTahmin[]) => t.some((x) => x.st === 'bekliyor')

/** Ölçülen tahminin bölgesi, isabeti, farkı (ölçülmemişte null). */
export function tahminSonucu(s: Pick<IkiliSabitDegerleri, 'BAND'>, x: Pick<IkiliTahmin, 'olcum' | 'tahmin' | 'st'>) {
  const tahminBolge = bolgeOf(s, x.tahmin)
  if (x.st !== 'olculdu' || !x.olcum) return { bolge: null, tahminBolge, isabet: null, fark: null }
  const bolge = bolgeOf(s, x.olcum.ort)
  return { bolge, tahminBolge, isabet: bolge === tahminBolge, fark: Math.abs(x.tahmin - x.olcum.ort) }
}

// ─── Kilit kapıları ─────────────────────────────────────────────────────────

export type IkiliRedNedeni = 'LISTE_DISI' | 'AYNI_COIN' | 'ADIM' | 'BEKLEYEN_VAR' | 'TUR_DOLU'
export type IkiliKapiSonucu = { tamam: true } | { tamam: false; neden: IkiliRedNedeni | 'PENCERE_ESKI' }

export interface IkiliKarari {
  a: string
  b: string
  pencereMs: number
  tahminAdim: number
}

/** Kilit kapıları sözleşme §3 sırasıyla; ilk tutan döner. `simdiMs` sunucu saati. */
export function ikiliKapisi(s: IkiliSabitDegerleri, tahminler: readonly IkiliTahmin[], k: IkiliKarari, simdiMs: number): IkiliKapiSonucu {
  if (!s.A_SYMS.includes(k.a) || !s.B_SYMS.includes(k.b)) return { tamam: false, neden: 'LISTE_DISI' }
  if (k.a === k.b) return { tamam: false, neden: 'AYNI_COIN' }
  if (!Number.isInteger(k.tahminAdim) || Math.abs(k.tahminAdim) > adimSiniri(s)) return { tamam: false, neden: 'ADIM' }
  if (bekleyenVar(tahminler)) return { tamam: false, neden: 'BEKLEYEN_VAR' }
  const bugun = gunSiniriMs(s, simdiMs)
  if (k.pencereMs % s.IVMS !== 0 || k.pencereMs > bugun || k.pencereMs < bugun - s.PENCERE_OMRU_GUN * s.IVMS) {
    return { tamam: false, neden: 'PENCERE_ESKI' }
  }
  if (olculenler(tahminler).length >= s.ROUND) return { tamam: false, neden: 'TUR_DOLU' }
  return { tamam: true }
}

/** Kapı reddi → hata (400 `INVALID_DECISION {neden}` · 409 `PENCERE_ESKI`). */
export function ikiliReddi(k: Extract<IkiliKapiSonucu, { tamam: false }>, s: Pick<IkiliSabitDegerleri, 'IVMS' | 'PENCERE_OMRU_GUN'>, simdiMs: number): TrainHatasi {
  if (k.neden === 'PENCERE_ESKI') {
    const bugun = gunSiniriMs(s, simdiMs)
    return new TrainHatasi('PENCERE_ESKI', 'The measuring window is out of date; refresh the preview', {
      enGec: bugun,
      enErken: bugun - s.PENCERE_OMRU_GUN * s.IVMS,
    })
  }
  return new TrainHatasi('INVALID_DECISION', 'Guess cannot be locked', { neden: k.neden })
}

// ─── Ölçüm ve kaçan seri ────────────────────────────────────────────────────

/** Ham iki seri (kaynaktan; null = okunamadı) → pencereye süzülmüş ölçüm ya da eksik seri adı. */
export function seridenOlc(
  s: IkiliSabitDegerleri,
  hamA: readonly Mum[] | null,
  hamB: readonly Mum[] | null,
  pencereMs: number,
): { olcum: IkiliOlcum; eksik: null } | { olcum: null; eksik: IkiliEksik } {
  const a = hamA ? pencereMumlari(s, hamA, pencereMs) : null
  const b = hamB ? pencereMumlari(s, hamB, pencereMs) : null
  const eksik = eksikSeri(s, a, b, pencereMs)
  if (eksik) return { olcum: null, eksik }
  const olcum = olc(s, a!, b!)
  // Sabit seri (sıfır varyans) ölçülemez: veri geldi ama ölçü tanımsız → iki seri de «ölçülemedi» sayılır, uydurma yok.
  return olcum ? { olcum, eksik: null } : { olcum: null, eksik: 'ikisi' }
}

/** Yeni tahmin (kilit anı, deneme 1). Ölçüm geldiyse `olculdu`, gelmediyse `bekliyor`. */
export function yeniTahmin(
  s: IkiliSabitDegerleri,
  id: string,
  n: number,
  k: IkiliKarari,
  kilitMs: number,
  sonuc: ReturnType<typeof seridenOlc>,
): IkiliTahmin {
  return {
    id, n, a: k.a, b: k.b, pencereMs: k.pencereMs, kilitMs, tahminAdim: k.tahminAdim, tahmin: tahminDegeri(s, k.tahminAdim),
    st: sonuc.olcum ? 'olculdu' : 'bekliyor', deneme: 1, ilkDenemeMs: kilitMs, sonDenemeMs: kilitMs, canliMs: 0,
    olcum: sonuc.olcum, sonucMs: sonuc.olcum ? kilitMs : null, eksikSeri: sonuc.eksik, gecikmeli: false,
  }
}

/** Bekleyen tahmin için deneme zamanı geldi mi (son denemeden ≥ DENEME_MS). */
export const denemeZamani = (s: Pick<IkiliSabitDegerleri, 'DENEME_MS'>, x: Pick<IkiliTahmin, 'st' | 'sonDenemeMs'>, simdiMs: number) =>
  x.st === 'bekliyor' && simdiMs - x.sonDenemeMs >= s.DENEME_MS

/**
 * Bir yeniden denemenin sonucunu uygular (sözleşme §3 «Kaçan seri»). Ara ≤ 2 × DENEME_MS ise süre `canliMs`e eklenir
 * (süreç kapalı / worker durmuş / makine uyumuşsa boşluk eklenmez). Başarı → `olculdu` (gecikmeli); tavan (deneme ≥
 * DENEME_TAVANI ∧ canliMs ≥ TAVAN_MS) → `void`; aksi `bekliyor`. Ağ hatası da deneme sayılır (sonuc.eksik dolu gelir).
 * Değişen yeni kayıt döner; girdi değişmez.
 */
export function denemeUygula(s: IkiliSabitDegerleri, x: IkiliTahmin, sonuc: ReturnType<typeof seridenOlc>, simdiMs: number): IkiliTahmin {
  if (x.st !== 'bekliyor') throw new RangeError(`ikili: ${x.id} bekliyor değil`)
  const ara = simdiMs - x.sonDenemeMs
  const y: IkiliTahmin = {
    ...x,
    deneme: x.deneme + 1,
    sonDenemeMs: simdiMs,
    canliMs: x.canliMs + (ara > 0 && ara <= 2 * s.DENEME_MS ? ara : 0),
  }
  if (sonuc.olcum) return { ...y, st: 'olculdu', olcum: sonuc.olcum, eksikSeri: null, sonucMs: simdiMs, gecikmeli: true }
  y.eksikSeri = sonuc.eksik
  if (y.deneme >= s.DENEME_TAVANI && y.canliMs >= s.TAVAN_MS) return { ...y, st: 'void', sonucMs: simdiMs, gecikmeli: true }
  return y
}

/** Tur sonu: ROUND ölçülen tahmin → KAPANDI; VOID sayılmaz (tur sürer). Bekleyen varken kapanmaz. */
export function ikiliTurSonu(s: Pick<IkiliSabitDegerleri, 'ROUND'>, t: readonly IkiliTahmin[]): 'KAPANDI' | null {
  return olculenler(t).length >= s.ROUND && !bekleyenVar(t) ? 'KAPANDI' : null
}

/** Seri günü (KARAR 32): KAPANDI'nın karar anı = ROUND'uncu ölçülen tahminin KİLİT anı (gecikmeli ölçümde de). */
export function turKararAni(s: Pick<IkiliSabitDegerleri, 'ROUND'>, t: readonly IkiliTahmin[]): number | null {
  const o = olculenler(t).sort((x, y) => x.n - y.n)
  return o.length >= s.ROUND ? o[s.ROUND - 1]!.kilitMs : null
}

// ─── Karne (pilot renderK5 :622-:633) ───────────────────────────────────────

export interface IkiliTurKarnesi {
  olculen: number
  boyu: number
  isabet: number
  tembel: number
  kazandi: boolean
  /** |tahmin − ort| ortalaması (pilot `gap`); ölçüm yoksa null. */
  ortFark: number | null
  /** |r15 − ort| ortalaması (pilot `sh`, «15 DAYS VS AVERAGE»); ölçüm yoksa null. */
  kisaUzaklik: number | null
  void: number
}

/** Tur karnesi — yalnız ölçülen tahminlerden (VOID ayrı sayılır). */
export function ikiliTurKarnesi(s: Pick<IkiliSabitDegerleri, 'BAND' | 'ROUND'>, t: readonly IkiliTahmin[]): IkiliTurKarnesi {
  const L = olculenler(t)
  const isabet = L.filter((x) => tahminSonucu(s, x).isabet).length
  const tembel = L.filter((x) => bolgeOf(s, x.olcum!.ort) === 'BIRLIKTE').length
  const ort = (f: (x: IkiliTahmin) => number) => (L.length ? L.reduce((a, x) => a + f(x), 0) / L.length : null)
  return {
    olculen: L.length,
    boyu: s.ROUND,
    isabet,
    tembel,
    kazandi: isabet > tembel,
    ortFark: ort((x) => Math.abs(x.tahmin - x.olcum!.ort)),
    kisaUzaklik: ort((x) => Math.abs(x.olcum!.r15 - x.olcum!.ort)),
    void: t.filter((x) => x.st === 'void').length,
  }
}

export interface IkiliTabloSatiri {
  a: string
  b: string
  r15: number
  r30: number
  r90: number
  r120: number
  ort: number
  pencereMs: number
}

/** Kare 4 tablo: çift başına SON ölçüm (kilit anına göre, satırlar son ölçüm sırasıyla; aynı çiftin iki yönü ayrı satır — pilotta A ve B listeleri ayrık rol). */
export function ikiliTablosu(t: readonly IkiliTahmin[]): IkiliTabloSatiri[] {
  const son = new Map<string, IkiliTahmin>()
  for (const x of olculenler(t).sort((p, q) => p.kilitMs - q.kilitMs || p.n - q.n)) {
    son.delete(`${x.a}·${x.b}`) // satır sırası = son ölçümün sırası
    son.set(`${x.a}·${x.b}`, x)
  }
  return [...son.values()].map((x) => ({ a: x.a, b: x.b, ...x.olcum!, pencereMs: x.pencereMs }))
}

// ─── Süre tavanı (P09 EXPIRE d1 birebir) ───────────────────────────────────

/** Bekleyen tahmin varken ya da tahmin yokken null: sayaç son KİLİT anından. VOID tahmin de kilittir (sayılır). */
export function ikiliSureDurumu(t: SureSabitDegerleri, tahminler: readonly IkiliTahmin[], simdiMs: number) {
  return yarimTurSuresi(t, tahminler.map((x) => ({ lockT: x.kilitMs, aktif: x.st === 'bekliyor' })), simdiMs)
}

// ─── Kalıp nesnesi (motor bağı `kalip.kayit.ts` › P10 bölümü) ───────────────

const ms = z.number().int().nonnegative()
const coin = z.string().regex(/^[A-Z0-9]{2,10}$/)
const olcumSemasi = z.object({ r15: z.number(), r30: z.number(), r90: z.number(), r120: z.number(), ort: z.number() }).strict()

/**
 * İç karar (sunucunun kurduğu; istemci gövdesi `IkiliKararGovdesiSemasi` strict olduğundan `baglam` gönderemez).
 * `baglam.sonuc` = kilit anında okunan iki serinin ölçümü ya da eksik seri adı; `simdiMs` sunucu saati (kapılar).
 * Sıra `n` kararda DEĞİL: kayıtta tur kilidi altında `önceki tahmin sayısı + 1` (d1 Z4; sefer = 1 tur). `id` = istemcinin tekrar anahtarı (aynı id no-op). `tahmin` kapıda yeniden hesaplanır (kayıt
 * `yeniTahmin`den; iç karardaki değer yalnız `kararGorunur` içindir).
 */
export const IkiliIcKarariSemasi = z
  .object({
    id: z.string().min(1),
    a: coin,
    b: coin,
    pencereMs: ms,
    tahminAdim: z.number(),
    /** = tahminAdim × STEP, sunucu hesaplar (`kararGorunur` bunu verir; istemci bölmez). */
    tahmin: z.number(),
    baglam: z
      .object({
        simdiMs: ms,
        sonuc: z.union([
          z.object({ olcum: olcumSemasi, eksik: z.null() }).strict(),
          z.object({ olcum: z.null(), eksik: z.enum(['a', 'b', 'ikisi']) }).strict(),
        ]),
      })
      .strict(),
  })
  .strict()
export type IkiliIcKarari = z.infer<typeof IkiliIcKarariSemasi>

function kararHatasi(mesaj: string, ayrinti?: Record<string, unknown>): TrainHatasi {
  return new TrainHatasi('INVALID_DECISION', mesaj, ayrinti)
}

const durumKopyasi = (d: IkiliTurDurumu): IkiliTurDurumu => ({ tahminler: d.tahminler.map((x) => ({ ...x, olcum: x.olcum && { ...x.olcum } })) })

/** Turun sonucu (KAPANDI): tahmin kayıtları (karne ve kanıt) + tur karnesi; net 0, dolum yok (KARAR 3 istisnası). */
export function ikiliTurSonucu(s: IkiliSabitDegerleri, d: IkiliTurDurumu): KalipAdimi<IkiliTurDurumu> {
  return { durum: 'KAPANDI', dolumlar: [], durumVerisi: d, netP1x: 0, sonuc: { ...ikiliTurKarnesi(s, d.tahminler), tahminKayitlari: d.tahminler } }
}

/** Tahmin ekle (kapı → kayıt); ROUND ölçülen olunca KAPANDI. Kapı tutmazsa hata. */
function tahminEkle(s: IkiliSabitDegerleri, onceki: IkiliTurDurumu, k: IkiliIcKarari): KalipAdimi<IkiliTurDurumu> {
  const kapi = ikiliKapisi(s, onceki.tahminler, k, k.baglam.simdiMs)
  if (!kapi.tamam) throw ikiliReddi(kapi, s, k.baglam.simdiMs)
  const d = durumKopyasi(onceki)
  d.tahminler.push(yeniTahmin(s, k.id, onceki.tahminler.length + 1, k, k.baglam.simdiMs, k.baglam.sonuc)) // d1 Z4: sıra kilit altında
  return ikiliTurSonu(s, d.tahminler) ? ikiliTurSonucu(s, d) : { durum: 'ACIK', dolumlar: [], durumVerisi: d }
}

/**
 * Bir yeniden denemenin adımı (motorun `bekleyenleriDene` bağı; ağ okuması çağıranda). Bekleyen tahmin yoksa ya da
 * deneme zamanı gelmediyse null. Tur ROUND ölçülenle dolarsa KAPANDI.
 */
export function ikiliDenemeAdimi(
  s: IkiliSabitDegerleri,
  tur: Pick<TurGorunumu<unknown, IkiliTurDurumu>, 'durum' | 'durumVerisi'>,
  sonuc: ReturnType<typeof seridenOlc>,
  simdiMs: number,
): KalipAdimi<IkiliTurDurumu> | null {
  const i = tur.durumVerisi.tahminler.findIndex((x) => denemeZamani(s, x, simdiMs))
  if (i < 0) return null
  const d = durumKopyasi(tur.durumVerisi)
  d.tahminler[i] = denemeUygula(s, d.tahminler[i]!, sonuc, simdiMs)
  return ikiliTurSonu(s, d.tahminler) ? ikiliTurSonucu(s, d) : { durum: tur.durum, dolumlar: [], durumVerisi: d }
}

export const ikiliKalibi: TrainKalibi<IkiliIcKarari, IkiliTurDurumu> = {
  id: 'ikili',
  canliFiyatGerekir: false,

  /** İç kararı doğrula (sunucu kurdu; biçim bozuksa 400). Kapılar `ac`/`kararVer`de (tur durumu orada). */
  dogrula(_sabitler, karar) {
    const r = IkiliIcKarariSemasi.safeParse(karar)
    if (!r.success) throw kararHatasi('Invalid guess decision', { sorunlar: r.error.issues.map((i) => i.path.join('.')) })
    return r.data
  },

  /** İlk kilit turu açar (sefer = 1 tur). Sembol bilgi amaçlı: ilk tahminin birinci coini (aralık '-': mum hattı işlemez). */
  ac(sabitler, karar): KalipAcilisi<IkiliTurDurumu> {
    const s = ikiliSabitleri(sabitler)
    const adim = tahminEkle(s, { tahminler: [] }, ikiliKalibi.dogrula(sabitler, karar))
    return { durum: 'ACIK', sembol: ikiliSembol(karar.a), aralik: '-', dolumlar: [], durumVerisi: adim.durumVerisi }
  },

  /** Açık tura tahmin ekle (2.–ROUND'uncu ölçülen). Aynı id ikinci kez gelirse no-op. */
  kararVer(sabitler, tur, karar): KalipAdimi<IkiliTurDurumu> {
    const s = ikiliSabitleri(sabitler)
    const k = ikiliKalibi.dogrula(sabitler, karar)
    if (tur.durumVerisi.tahminler.some((x) => x.id === k.id)) return { durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }
    return tahminEkle(s, tur.durumVerisi, k)
  },

  /** Aralık '-': mum hattı bu turu işlemez (`aralikMs('-') === null`); çağrılırsa durum aynen (geçmiş pencere ölçüsü). */
  ilerlet(_sabitler, tur): KalipAdimi<IkiliTurDurumu> {
    return { durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }
  },

  /** Sefer = 1 tur (KARAR 39, P04/P09 emsali): tur terminal olunca sefer BITTI. VOID tahmin turu bitirmez (tur içinde). */
  seferTamamMi: (turlar) => turlar.length > 0 && turlar.every((t) => TERMINAL_TUR_DURUMLARI.has(t.durum)),
}
