/**
 * TRAIN · KALIP `rejim` (ALGI) — P09 trend mi yatay mı (kavram T012) · S-P09-2 (2026-11-02)
 * `P09-PLAN-2026-11-02.md` §3 Sözleşme. Kural pilottan BİREBİR
 * (`icerik/pilotlar/P09-T012-trend-yatay.html`; DERSLER KARAR 10 — ders değişmez):
 * `boxOf` · `watr` · `verdict` · `fakes` · `judge` · `lock` · `onClose` · `catchUp` ·
 * `renderF4` · `renderF5` · `sentence`. Vektör = pilotun kendi fonksiyonları başsız
 * Chrome'da gerçek BTCUSDT 15m mumlarla (`tests/sk/train/vektorler/p09.json`, C-P09).
 *
 * KURAL (sözleşme §3):
 *   kutu ....... kilitten önce KAPANMIŞ son BOXN mumun en yüksek / en düşük fiyatı (kilit
 *                anını içeren mum kutuya da pencereye de girmez). Yön payı = |son kapanış −
 *                ilk açılış| ÷ (üst − alt) (pilot `boxOf.dir`).
 *   ATR ........ Wilder(ATRN), kilitten önce kapanmış son NK mum (`atr.ts`, KARAR 34); kilitte donar.
 *   pencere .... winStart = floor(lockT/IVMS)·IVMS + IVMS, WIN mum.
 *   sonuç ...... penceredeki WIN. kapanış: kutunun içi (kenar dahil) YATAY (`range`) · kenarın
 *                ≥ AWAY×ATR dışı TREND (`trend`) · arası KARARSIZ (`mixed`, puan yok).
 *   doğru ...... TREND → TREND, YATAY → YATAY. KARARSIZ ve VOID puanlanmaz.
 *   sahte ...... penceredeki kapanışlarda bir dışarıda → içeride geçişi.
 *   kapı ....... açık okuma < MAXO ∧ (sefer 3 okumayla dolu değil) ∧ son kilitten sonra ≥ SPACE
 *                kapanmış mum ∧ kutu + ATR hazır. Ret 400 `INVALID_DECISION {neden}`.
 *   BOX_CHANGED  beklenen = floor(lockT/IVMS)·IVMS − IVMS (kutunun son mumu). Kayıt onu henüz
 *                taşımıyorsa 409 `OTURUYOR`; istemcinin gördüğü `kutuSonMumMs` ≠ beklenen ise
 *                409 `KAPANIS`. Oyuncu görmediği kutuyu kilitlemez.
 *
 * TUR = SEFER (P04 emsali, KARAR 39 hedefTur 1): bir tur MAXO okuma taşır; ilk kilit turu
 * açar, sonrakiler aynı tura eklenir (`kararVer`). Okumaların hepsi sonuçlanınca tur KAPANDI
 * (net 0, dolum yok, ücret yok — KARAR 3 istisnası); bir okuma VOID ise tur VOID (pilot
 * «VOID okumalı tur seri vermez», KARAR 33). Oyuncu yokken sunucu her kapanmış 15m mumu
 * işler (KARAR 5). Kayıtta iç boşluk varsa yalnız o mumu penceresinde taşıyan okuma VOID
 * (`kismiVoid`, KARAR 140); öteki okumalar bekler.
 *
 * Bilerek yapılan tanım düzeltmesi (kural aynı): pilot canlıda ATR'yi limit NK'nin son mumu
 * oluşan mum olduğundan NK−1 kapanmış mumla alır; sunucu tam NK kapanmış mum alır
 * (vektörde `pilotCanli` ayrı alan, P04 `pilotSma` emsali). Pilotun deneme/süre tavanı
 * (`TRY_MAX` · `RETRY_MS` · `TRY_MS`) tarayıcı kuralıdır; VOID'in tek sahibi motor hattıdır.
 *
 * ⚠ SAF: DB/Redis/saat yok. ATR yalnız `atr.ts`'den. `bolge.ts`'e dokunulmaz.
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { mumDizisiniDenetle, wilderAtr } from '../atr'
import { TERMINAL_TUR_DURUMLARI, TrainHatasi, sayiSabiti, type CanliFiyat, type DersSabitleri, type KalipAcilisi, type KalipAdimi, type TrainKalibi, type TurGorunumu } from '../kalip.arayuz'

// ─── Sabitler (pilot :256 aynen; kaynak izi `kaynak-izi/kayit.json`) ─────────

/** P09 ders sabitleri — pilotun sabit satırı. Ders JSON'u (C-P09) aynı ad ve değerleri taşır; kalıp yalnız gelen `sabitler`den okur. */
export const REJIM_SABITLERI = {
  SYM: 'BTCUSDT', IV: '15m', IVMS: 900_000, NK: 96, IV1: '1h', IVMS1: 3_600_000, NK1: 72,
  BOXN: 16, WIN: 16, AWAY: 1, MAXO: 3, SPACE: 4, NARROW: 3, DIRY: 0.5, ATRN: 14,
} as const

export interface RejimSabitDegerleri {
  SYM: string
  IV: string
  IVMS: number
  NK: number
  IVMS1: number
  BOXN: number
  WIN: number
  AWAY: number
  MAXO: number
  SPACE: number
  NARROW: number
  DIRY: number
  ATRN: number
}

function metinSabiti(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string' || !s.deger) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return s.deger
}

/**
 * S-P09-4 · yarım tur süre sabitleri (EXPIRE d1 §3 · P09-PLAN :422, kaynak izi SZDYJYT2): pilotta yok, ders JSON'unda.
 * Ayrı okunur — `rejimSabitleri` bunları İSTEMEZ: tur, açılış anının sabit kopyasını taşır; bu sabitlerden önce açılan
 * tur da kalıbın her çağrısında çalışmalı (süre okuyucusu kopyayı dersin güncel değerleriyle tamamlar, tur.service).
 */
export const REJIM_SURE_SABITLERI = { IDLE_BELL_MS: 604_800_000, IDLE_CLOSE_MS: 1_209_600_000 } as const

export interface RejimSureSabitDegerleri {
  IDLE_BELL_MS: number
  IDLE_CLOSE_MS: number
}

export function rejimSureSabitleri(sabitler: DersSabitleri): RejimSureSabitDegerleri {
  const d = { IDLE_BELL_MS: sayiSabiti(sabitler, 'IDLE_BELL_MS'), IDLE_CLOSE_MS: sayiSabiti(sabitler, 'IDLE_CLOSE_MS') }
  for (const ad of ['IDLE_BELL_MS', 'IDLE_CLOSE_MS'] as const) {
    if (!Number.isInteger(d[ad]) || d[ad] < 1) throw new RangeError(`rejim: ${ad} pozitif tamsayı olmalı`)
  }
  if (d.IDLE_BELL_MS >= d.IDLE_CLOSE_MS) throw new RangeError('rejim: zil kapanıştan önce gelmeli')
  return d
}

/** S-P09-4 · uykudaki turun süre durumu (EXPIRE d1 §2): sayaç son KİLİT anından (`lockT`, sonuç anı değil). */
export interface RejimSureDurumu {
  sonKilitMs: number
  okunan: number
  /** son kilit + IDLE_BELL_MS geçti (tek dönüş zili) */
  hatirlat: boolean
  /** son kilit + IDLE_CLOSE_MS geçti (SURESI_DOLDU) */
  kapat: boolean
}

/** Açık okuma varken ya da okuma yokken null: puanlama kesilmez, süre işlemez. */
export function rejimSureDurumu(t: RejimSureSabitDegerleri, okumalar: readonly Okuma[], simdiMs: number): RejimSureDurumu | null {
  if (!okumalar.length || okumalar.some(rejimAcikMi)) return null
  const sonKilitMs = Math.max(...okumalar.map((z) => z.lockT))
  const gecen = simdiMs - sonKilitMs
  return { sonKilitMs, okunan: okumalar.length, hatirlat: gecen >= t.IDLE_BELL_MS, kapat: gecen >= t.IDLE_CLOSE_MS }
}

/** Ders sabitlerini oku (yoksa hata — sabit uydurulmaz). */
export function rejimSabitleri(sabitler: DersSabitleri): RejimSabitDegerleri {
  const s = (ad: string) => sayiSabiti(sabitler, ad)
  const d: RejimSabitDegerleri = {
    SYM: metinSabiti(sabitler, 'SYM'), IV: metinSabiti(sabitler, 'IV'),
    IVMS: s('IVMS'), NK: s('NK'), IVMS1: s('IVMS1'), BOXN: s('BOXN'), WIN: s('WIN'), AWAY: s('AWAY'),
    MAXO: s('MAXO'), SPACE: s('SPACE'), NARROW: s('NARROW'), DIRY: s('DIRY'), ATRN: s('ATRN'),
  }
  for (const ad of ['IVMS', 'NK', 'IVMS1', 'BOXN', 'WIN', 'MAXO', 'SPACE', 'ATRN'] as const) {
    if (!Number.isInteger(d[ad]) || d[ad] < 1) throw new RangeError(`rejim: ${ad} pozitif tamsayı olmalı`)
  }
  if (d.NK < d.BOXN || d.NK < d.ATRN + 1) throw new RangeError('rejim: NK kutuyu ve ATR tohumunu taşımalı')
  return d
}

// ─── Kayıt tipleri (alan adları sözleşme §3 · pilot `S.calls` karşılığı) ─────

export type RejimKarari = 'TREND' | 'YATAY'
export type RejimDurumu = 'run' | 'range' | 'trend' | 'mixed' | 'void'
export type RejimRetNedeni = 'MAXO' | 'TUR_DOLU' | 'SPACE' | 'HAZIR_DEGIL'

/** Okuma kaydı — kilitte dondurulan kutu/ATR/ölçüler + pencere yürüyüşü (pilot `S.calls[]`). */
export interface Okuma {
  id: string
  n: number
  rejim: RejimKarari
  st: RejimDurumu
  lockT: number
  lockP: number
  ust: number
  alt: number
  ilkMumMs: number
  sonMumMs: number
  /** Kutunun ilk açılışı ve son kapanışı — yön payının girdisi (önizlemede yok, §4 S9). */
  ilkAcilis: number
  kutuSonKapanis: number
  atr: number
  yukseklikAtr: number
  yonPayi: number
  winStart: number
  winEnd: number
  /** Penceredeki kapanmış mum sayısı (pilot `z.k`). */
  k: number
  sahte: number
  /** Son penceredeki kapanışın kutuya göre yeri (pilot `z.out`: 'u' üstte · 'd' altta · null içeride). */
  disari: 'u' | 'd' | null
  sonKapanis?: number
  endClose?: number
  resT?: number
  /** KARAR 140: VOID nedeni ve kaydı alınamayan mumun açılışı; yalnız `void`te. */
  voidNeden?: string
  voidMs?: number
}

export interface RejimTurDurumu {
  okumalar: Okuma[]
}

/** Sunucunun tamamladığı karar (K): oyuncunun seçimi + gördüğü kutunun son mumu + sunucu bağlamı. */
export interface RejimKarariIc {
  id: string
  rejim: RejimKarari
  kutuSonMumMs: number
  baglam: {
    /** Son NK + 1 KAPANMIŞ 15m mum (sunucu klines; istemci veremez) — kilitte beklenen muma kadar kesilir. */
    mumlar: Mum[]
    n: number
  }
}

// ─── Gövde şemaları ──────────────────────────────────────────────────────────

const fiyat = z.number().finite().positive()
const ms = z.number().int().nonnegative()

/** `POST /sefer/:id/tur` gövdesinin `karar` alanı: yalnız seçim + ekranda görülen kutunun son mumu (strict: bağlam yok). */
export const RejimGovdesiSemasi = z.object({ rejim: z.enum(['TREND', 'YATAY']), kutuSonMumMs: ms }).strict()

const MumSemasi = z
  .object({ openTime: z.number().int(), open: fiyat, high: fiyat, low: fiyat, close: fiyat, volume: z.number().finite().nonnegative(), closeTime: z.number().int() })
  .strict()

/** Uç işleyicisinin kalıba verdiği ham karar (bağlamı SUNUCU doldurur). */
export const RejimHamKarariSemasi = z
  .object({
    id: z.string().min(1).max(200),
    rejim: z.enum(['TREND', 'YATAY']),
    kutuSonMumMs: ms,
    baglam: z.object({ mumlar: z.array(MumSemasi).max(1000), n: z.number().int().min(1) }).strict(),
  })
  .strict()

// ─── Saf ölçüler (pilot boxOf · verdict · fakes · posTxt) ────────────────────

export interface RejimKutusu {
  ust: number
  alt: number
  ilkMumMs: number
  sonMumMs: number
  ilkAcilis: number
  sonKapanis: number
  yonPayi: number
}

/** Pilot `boxOf`: kapanmış mumların son BOXN'i; yetmezse null. */
export function rejimKutusu(s: Pick<RejimSabitDegerleri, 'BOXN'>, kapanmis: readonly Mum[]): RejimKutusu | null {
  if (kapanmis.length < s.BOXN) return null
  const b = kapanmis.slice(-s.BOXN)
  const ust = Math.max(...b.map((c) => c.high))
  const alt = Math.min(...b.map((c) => c.low))
  const ilk = b[0]!
  const son = b[b.length - 1]!
  return { ust, alt, ilkMumMs: ilk.openTime, sonMumMs: son.openTime, ilkAcilis: ilk.open, sonKapanis: son.close, yonPayi: ust > alt ? Math.abs(son.close - ilk.open) / (ust - alt) : 0 }
}

/** Kilit anına göre kutunun son mumunun açılışı (`BOX_CHANGED` formülü). */
export function beklenenKutuSonMumMs(s: Pick<RejimSabitDegerleri, 'IVMS'>, lockT: number): number {
  return Math.floor(lockT / s.IVMS) * s.IVMS - s.IVMS
}

/** Pilot `lock`: pencere = kilit mumundan sonraki WIN mum. */
export function rejimPenceresi(s: Pick<RejimSabitDegerleri, 'IVMS' | 'WIN'>, lockT: number): { winStart: number; winEnd: number } {
  const winStart = Math.floor(lockT / s.IVMS) * s.IVMS + s.IVMS
  return { winStart, winEnd: winStart + s.WIN * s.IVMS }
}

/** Pilot `verdict`: WIN. kapanış kutuya göre. */
export function rejimHukmu(s: Pick<RejimSabitDegerleri, 'AWAY'>, z: Pick<Okuma, 'ust' | 'alt' | 'atr'>, kapanis: number): 'range' | 'trend' | 'mixed' {
  if (kapanis >= z.alt && kapanis <= z.ust) return 'range'
  const disari = kapanis > z.ust ? kapanis - z.ust : z.alt - kapanis
  return disari >= s.AWAY * z.atr ? 'trend' : 'mixed'
}

/** Pilot `fakes`: kapanış dizisinde dışarıda → içeride geçişi sayısı. */
export function sahteKirilimSay(z: Pick<Okuma, 'ust' | 'alt'>, kapanislar: readonly number[]): number {
  let o: 'u' | 'd' | null = null
  let n = 0
  for (const c of kapanislar) {
    const x = c > z.ust ? 'u' : c < z.alt ? 'd' : null
    if (!x && o) n++
    o = x
  }
  return n
}

export type RejimKonumu = { yer: 'ICERIDE' | 'UST' | 'ALT'; atr: number }

/** Pilot `posTxt`: fiyatın kutuya göre yeri; dışarıdaysa kenardan uzaklık ATR biriminde. */
export function rejimKonumu(z: Pick<Okuma, 'ust' | 'alt' | 'atr'>, p: number): RejimKonumu {
  if (p >= z.alt && p <= z.ust) return { yer: 'ICERIDE', atr: 0 }
  return p > z.ust ? { yer: 'UST', atr: (p - z.ust) / z.atr } : { yer: 'ALT', atr: (z.alt - p) / z.atr }
}

export const rejimAcikMi = (z: Pick<Okuma, 'st'>) => z.st === 'run'
export const rejimPuanlandiMi = (z: Pick<Okuma, 'st'>) => z.st === 'trend' || z.st === 'range'
/** Pilot `right`: puanlanan okumada seçim = sonuç; puanlanmayanda null. */
export function rejimDogruMu(z: Pick<Okuma, 'st' | 'rejim'>): boolean | null {
  if (!rejimPuanlandiMi(z)) return null
  return (z.rejim === 'TREND') === (z.st === 'trend')
}

// ─── Kilit kapısı (pilot judge) ──────────────────────────────────────────────

export interface RejimKapisi {
  neden: RejimRetNedeni | null
  /** SPACE: kalan kapanmış mum ve kilidin açılacağı an (kalan mumun kapanışı). */
  kalanMum: number | null
  sonrakiKilitMs: number | null
}

/**
 * Pilot `judge` (:425-432) — sıra: TUR_DOLU (sefer = 1 tur = MAXO okuma; üçü kilitliyse yer açılmaz — pilotun MAXO
 * cümlesi «biri puanlanınca yer açılır» bu modelde yanlış olurdu, DENETIM-INIS-SP09 D1) · MAXO (açık okuma; tur boyu =
 * MAXO olduğu sürece TUR_DOLU'dan sonra erişilmez, sözleşme nedeni kalır) · SPACE (son kilitten sonra kapanmış mum,
 * pilot `since`) · HAZIR_DEGIL (kutu ya da ATR yok). `kapanmis` = sunucunun son kapanmış mumları.
 */
export function rejimKapisi(s: RejimSabitDegerleri, okumalar: readonly Okuma[], kapanmis: readonly Mum[]): RejimKapisi {
  const bos = { kalanMum: null, sonrakiKilitMs: null }
  if (okumalar.length >= s.MAXO) return { neden: 'TUR_DOLU', ...bos }
  if (okumalar.filter(rejimAcikMi).length >= s.MAXO) return { neden: 'MAXO', ...bos }
  if (okumalar.length) {
    const sonKilit = Math.max(...okumalar.map((z) => z.lockT))
    const since = kapanmis.filter((c) => c.openTime >= sonKilit).length
    if (since < s.SPACE) {
      const ilk = Math.ceil(sonKilit / s.IVMS) * s.IVMS // kilitten sonra açılan ilk mum
      return { neden: 'SPACE', kalanMum: s.SPACE - since, sonrakiKilitMs: ilk + s.SPACE * s.IVMS }
    }
  }
  if (!rejimKutusu(s, kapanmis) || !(atrOlc(s, kapanmis)! > 0)) return { neden: 'HAZIR_DEGIL', ...bos }
  return { neden: null, ...bos }
}

/** Wilder ATR(ATRN), son NK kapanmış mum; yoksa null. */
function atrOlc(s: Pick<RejimSabitDegerleri, 'NK' | 'ATRN'>, kapanmis: readonly Mum[]): number | null {
  return wilderAtr(kapanmis.slice(-s.NK), s.ATRN)
}

function kararHatasi(mesaj: string, ayrinti?: Record<string, unknown>): TrainHatasi {
  return new TrainHatasi('INVALID_DECISION', mesaj, ayrinti)
}

/** Kapı reddi → 400 `INVALID_DECISION {neden}` (P04 `bolgeReddi` emsali; iOS `SKTrainRejimReddi`). */
export function rejimReddi(k: RejimKapisi): TrainHatasi {
  return kararHatasi('Read is not open', { neden: k.neden, ...(k.kalanMum === null ? {} : { kalanMum: k.kalanMum, sonrakiKilitMs: k.sonrakiKilitMs }) })
}

const kutuDegisti = (neden: 'KAPANIS' | 'OTURUYOR', kutuSonMumMs: number) =>
  new TrainHatasi('BOX_CHANGED', neden === 'OTURUYOR' ? 'The 15m candle is settling' : 'The box changed', { neden, kutuSonMumMs })

/**
 * Okumayı kilitle (pilot `lock`). Sıra: kapı (TUR_DOLU · MAXO) → kayıt beklenen mumu taşımıyor (409 OTURUYOR) →
 * SPACE → istemcinin kutusu ≠ beklenen (409 KAPANIS) → hazırlık (HAZIR_DEGIL). Kutu ve ATR kilitte dondurulur.
 */
function rejimKilitle(s: RejimSabitDegerleri, k: RejimKarariIc, okumalar: readonly Okuma[], canli: CanliFiyat | null, kilitMs: number): Okuma {
  if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is unavailable')
  const beklenen = beklenenKutuSonMumMs(s, kilitMs)
  const kapanmis = k.baglam.mumlar.filter((m) => m.openTime <= beklenen)
  const on = rejimKapisi(s, okumalar, kapanmis)
  if (on.neden === 'TUR_DOLU' || on.neden === 'MAXO') throw rejimReddi(on)
  if (kapanmis[kapanmis.length - 1]?.openTime !== beklenen) throw kutuDegisti('OTURUYOR', beklenen)
  if (on.neden === 'SPACE') throw rejimReddi(on)
  if (k.kutuSonMumMs !== beklenen) throw kutuDegisti('KAPANIS', beklenen)
  if (on.neden) throw rejimReddi(on)
  const b = rejimKutusu(s, kapanmis)!
  const atr = atrOlc(s, kapanmis)!
  return {
    id: k.id, n: k.baglam.n, rejim: k.rejim, st: 'run', lockT: kilitMs, lockP: canli.fiyat,
    ust: b.ust, alt: b.alt, ilkMumMs: b.ilkMumMs, sonMumMs: b.sonMumMs, ilkAcilis: b.ilkAcilis, kutuSonKapanis: b.sonKapanis,
    atr, yukseklikAtr: (b.ust - b.alt) / atr, yonPayi: b.yonPayi, ...rejimPenceresi(s, kilitMs), k: 0, sahte: 0, disari: null,
  }
}

// ─── Pencere yürüyüşü (pilot onClose · catchUp) ──────────────────────────────

/** Pilot `onClose`: kapanmış bir 15m mum penceresindeki her açık okumaya. Değişen var mı döner. */
export function rejimMumuIsle(s: RejimSabitDegerleri, okumalar: Okuma[], c: Mum): boolean {
  let degisti = false
  for (const z of okumalar) {
    if (!rejimAcikMi(z) || c.openTime < z.winStart || c.openTime >= z.winEnd) continue
    degisti = true
    z.k += 1
    const x = c.close > z.ust ? 'u' : c.close < z.alt ? 'd' : null
    if (!x && z.disari) z.sahte += 1
    z.disari = x
    z.sonKapanis = c.close
    if (z.k >= s.WIN) {
      z.st = rejimHukmu(s, z, c.close)
      z.resT = c.closeTime
      z.endClose = c.close
    }
  }
  return degisti
}

/**
 * KARAR 140 · pilot `catchUp` :372: `g` açılışlı mumun kaydı alınamadı → yalnız o mumu penceresinde taşıyan açık
 * okuma VOID (`resT` = mumun sonu). Sonuçlanmış ve penceresi o mumdan sonra başlayan okumaya dokunulmaz.
 */
export function rejimKismiVoid(s: RejimSabitDegerleri, okumalar: Okuma[], g: number, neden: string): boolean {
  let degisti = false
  for (const z of okumalar) {
    if (!rejimAcikMi(z) || g < z.winStart || g >= z.winEnd) continue
    degisti = true
    z.st = 'void'
    z.resT = g + s.IVMS - 1
    z.voidNeden = neden
    z.voidMs = g
  }
  return degisti
}

/** Tur sonu: MAXO okumanın hepsi sonuçlandı mı; biri VOID ise tur VOID (pilot «bu tur seri vermez»). */
export function rejimTurSonu(s: RejimSabitDegerleri, okumalar: readonly Okuma[]): 'KAPANDI' | 'VOID' | null {
  if (okumalar.length < s.MAXO || okumalar.some(rejimAcikMi)) return null
  return okumalar.some((z) => z.st === 'void') ? 'VOID' : 'KAPANDI'
}

// ─── Karne (pilot renderF4 · renderF5) ───────────────────────────────────────

const ortalama = (a: readonly number[]): number | null => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)

export interface RejimTurKarnesi {
  kapanan: number
  boyu: number
  okumalar: Array<{ n: number; rejim: RejimKarari; st: RejimDurumu; ust: number; alt: number; yukseklikAtr: number; dogru: boolean | null }>
  okunan: number
  puanlanan: number
  dogru: number
  isabet: { trend: { dogru: number; toplam: number }; yatay: { dogru: number; toplam: number } }
  atrOrt: number | null
  /** Pilot tur rozeti: DAILY STREAK (3'ü sonuçlandı, VOID yok) · VOID (kapandı, VOID var) · AÇIK. */
  /** S-P09-4: SURESI_DOLDU yalnız sefer süre tavanıyla kapandıysa (karne katmanı yazar; burada okumadan türemez). */
  rozet: 'SERI' | 'VOID' | 'ACIK' | 'SURESI_DOLDU'
}

/** Pilot `renderF4`: turun okumaları (n sırası). */
export function rejimTurKarnesi(s: RejimSabitDegerleri, zs: readonly Okuma[]): RejimTurKarnesi {
  const t = zs.filter(rejimPuanlandiMi)
  const tc = t.filter((z) => z.rejim === 'TREND')
  const rc = t.filter((z) => z.rejim === 'YATAY')
  const kapanan = zs.filter((z) => !rejimAcikMi(z)).length
  const kapandi = zs.length >= s.MAXO && kapanan === zs.length
  const say = (a: readonly Okuma[]) => a.filter((z) => rejimDogruMu(z) === true).length
  return {
    kapanan, boyu: s.MAXO,
    okumalar: [...zs].sort((a, b) => a.n - b.n).map((z) => ({ n: z.n, rejim: z.rejim, st: z.st, ust: z.ust, alt: z.alt, yukseklikAtr: z.yukseklikAtr, dogru: rejimDogruMu(z) })),
    okunan: zs.length, puanlanan: t.length, dogru: say(t),
    isabet: { trend: { dogru: say(tc), toplam: tc.length }, yatay: { dogru: say(rc), toplam: rc.length } },
    atrOrt: ortalama(zs.filter((z) => z.atr > 0).map((z) => z.atr)),
    rozet: kapandi ? (zs.some((z) => z.st === 'void') ? 'VOID' : 'SERI') : 'ACIK',
  }
}

/** Pilot `sentence` dalları (sıra birebir): dar kutu → yönlü yaklaşma → sahte kırılım → yalnız isabet (null). */
export type RejimDali = 'dar' | 'yonlu' | 'sahte' | null

export interface RejimCumleGirdisi {
  ok: number
  scored: number
  trendOk: number
  trendN: number
  rangeOk: number
  rangeN: number
  inBox: number
  outBox: number
  dal: RejimDali
  /** dar: NARROW · yonlu: DIRY (yüzde) — eşik; a/b = TREND olan / grup (dar · yönlü), c/d = öteki grup. */
  esik: number | null
  a: number | null
  b: number | null
  c: number | null
  d: number | null
  fakeIn: number | null
  fakeOut: number | null
}

/** Pilot `sentence(zs)`: yalnız puanlanan okumalar (KARARSIZ ve VOID oranlara girmez). */
export function rejimCumleGirdisi(s: RejimSabitDegerleri, zs: readonly Okuma[]): RejimCumleGirdisi {
  const t = zs.filter(rejimPuanlandiMi)
  const sag = (a: readonly Okuma[]) => a.filter((z) => rejimDogruMu(z) === true).length
  const nT = (a: readonly Okuma[]) => a.filter((z) => z.st === 'trend').length
  const tc = t.filter((z) => z.rejim === 'TREND')
  const rc = t.filter((z) => z.rejim === 'YATAY')
  const taban = { ok: sag(t), scored: t.length, trendOk: sag(tc), trendN: tc.length, rangeOk: sag(rc), rangeN: rc.length, inBox: t.length - nT(t), outBox: nT(t) }
  const bos = { esik: null, a: null, b: null, c: null, d: null, fakeIn: null, fakeOut: null }
  const N = t.filter((z) => z.yukseklikAtr <= s.NARROW)
  const W = t.filter((z) => z.yukseklikAtr > s.NARROW)
  if (N.length && W.length) return { ...taban, ...bos, dal: 'dar', esik: s.NARROW, a: nT(N), b: N.length, c: nT(W), d: W.length }
  const D = t.filter((z) => z.yonPayi >= s.DIRY)
  const F = t.filter((z) => z.yonPayi < s.DIRY)
  if (D.length && F.length) return { ...taban, ...bos, dal: 'yonlu', esik: Math.round(s.DIRY * 100), a: nT(D), b: D.length, c: nT(F), d: F.length }
  const RR = t.filter((z) => z.st === 'range')
  const TT = t.filter((z) => z.st === 'trend')
  const avg = (a: readonly Okuma[]) => a.reduce((x, z) => x + z.sahte, 0) / a.length
  if (RR.length && TT.length) return { ...taban, ...bos, dal: 'sahte', fakeIn: avg(RR), fakeOut: avg(TT) }
  return { ...taban, ...bos, dal: null }
}

export interface RejimDersKarnesi {
  hazir: boolean
  okunan: number
  puanlanan: number
  dogru: number
  bitis: { yatay: number; trend: number; kararsiz: number }
  atrOrt: number | null
  dal: RejimDali
  cumle: RejimCumleGirdisi | null
  tum: { tur: number; okunan: number; puanlanan: number; dogru: number }
}

/**
 * Pilot `renderF5` + kare 4 «TÜM TURLAR»: oyuncunun BÜTÜN P09 okumaları. `hazir` = ≥ MAXO puanlanan okuma (pilot
 * `tAll.length >= 3`). KUTUDA BİTEN / KUTUDAN ÇIKAN puanlananlardan, KARARSIZ bütün okumalardan; ATR ort. puanlananlardan.
 */
export function rejimDersKarnesi(s: RejimSabitDegerleri, zs: readonly Okuma[], turSayisi: number): RejimDersKarnesi {
  const t = zs.filter(rejimPuanlandiMi)
  const dogru = t.filter((z) => rejimDogruMu(z) === true).length
  const hazir = t.length >= s.MAXO
  const cumle = hazir ? rejimCumleGirdisi(s, zs) : null
  return {
    hazir, okunan: zs.length, puanlanan: t.length, dogru,
    bitis: { yatay: t.filter((z) => z.st === 'range').length, trend: t.filter((z) => z.st === 'trend').length, kararsiz: zs.filter((z) => z.st === 'mixed').length },
    atrOrt: ortalama(t.map((z) => z.atr)),
    dal: cumle?.dal ?? null,
    cumle,
    tum: { tur: turSayisi, okunan: zs.length, puanlanan: t.length, dogru },
  }
}

// ─── Kalıp ───────────────────────────────────────────────────────────────────

function durumKopyasi(d: RejimTurDurumu): RejimTurDurumu {
  return { okumalar: d.okumalar.map((z) => ({ ...z })) }
}

function mumlariDenetle(s: RejimSabitDegerleri, mumlar: readonly Mum[]): void {
  try {
    mumDizisiniDenetle(mumlar) // ardışıklık dahil (atr.ts)
    for (let i = 0; i < mumlar.length; i++) {
      const m = mumlar[i]!
      if (m.openTime % s.IVMS !== 0 || m.closeTime !== m.openTime + s.IVMS - 1) throw new RangeError('aralık')
    }
  } catch (e) {
    if (e instanceof RangeError) throw new TrainHatasi('MARKET_OFFLINE', 'Candle history is incomplete')
    throw e
  }
}

/** Turun sonucu (KAPANDI ya da VOID): okuma kayıtları (karne ve kanıt) + tur karnesi. */
function turSonucu(s: RejimSabitDegerleri, d: RejimTurDurumu, durum: 'KAPANDI' | 'VOID', ek: Record<string, unknown> = {}): KalipAdimi<RejimTurDurumu> {
  const sonuc = { ...ek, ...rejimTurKarnesi(s, d.okumalar), okumaKayitlari: d.okumalar }
  return durum === 'VOID'
    ? { durum: 'VOID', dolumlar: [], durumVerisi: d, sonuc }
    : { durum: 'KAPANDI', dolumlar: [], durumVerisi: d, netP1x: 0, sonuc }
}

/** Sunucu ufku: işlenmiş son mum kilit mumunu geçtiyse kilit oraya kayar (pencere işlenmiş mumu atlamaz; P04 emsali). */
function kilitAni(s: RejimSabitDegerleri, tur: Pick<TurGorunumu<unknown, unknown>, 'sonIslenenMumMs'> | null, canli: CanliFiyat | null): number {
  const ufuk = tur?.sonIslenenMumMs == null ? -Infinity : tur.sonIslenenMumMs + s.IVMS
  return Math.max(canli?.zamanMs ?? 0, ufuk)
}

export const rejimKalibi: TrainKalibi<RejimKarariIc, RejimTurDurumu> = {
  id: 'rejim',
  canliFiyatGerekir: true,

  /** Ham kararı doğrula; mum dizisi sunucunun (ardışık, kapanmış 15m). Kutu ve ATR kilitte (`rejimKilitle`). */
  dogrula(sabitler, karar) {
    const s = rejimSabitleri(sabitler)
    const r = RejimHamKarariSemasi.safeParse(karar)
    if (!r.success) throw kararHatasi('Invalid read decision', { sorunlar: r.error.issues.map((i) => i.path.join('.')) })
    // NK + 1: kayıtta kilit mumundan sonraki bir mum da gelirse kutu/ATR yine beklenen mumda biten tam NK mumdan.
    const mumlar = r.data.baglam.mumlar.slice(-(s.NK + 1))
    mumlariDenetle(s, mumlar)
    return { id: r.data.id, rejim: r.data.rejim, kutuSonMumMs: r.data.kutuSonMumMs, baglam: { mumlar, n: r.data.baglam.n } }
  },

  ac(sabitler, karar, canli): KalipAcilisi<RejimTurDurumu> {
    const s = rejimSabitleri(sabitler)
    const z = rejimKilitle(s, karar, [], canli, kilitAni(s, null, canli))
    return { durum: 'ACIK', sembol: s.SYM, aralik: s.IV, dolumlar: [], durumVerisi: { okumalar: [z] } }
  },

  /** Açık tura okuma ekle (2. ve 3. okuma). Aynı id ikinci kez gelirse no-op. */
  kararVer(sabitler, tur, karar, canli): KalipAdimi<RejimTurDurumu> {
    const s = rejimSabitleri(sabitler)
    const k = rejimKalibi.dogrula(sabitler, karar)
    const onceki = tur.durumVerisi
    if (onceki.okumalar.some((z) => z.id === k.id)) return { durum: tur.durum, dolumlar: [], durumVerisi: onceki }
    const z = rejimKilitle(s, k, onceki.okumalar, canli, kilitAni(s, tur, canli))
    return { durum: 'ACIK', dolumlar: [], durumVerisi: { okumalar: [...durumKopyasi(onceki).okumalar, z] } }
  },

  /** Kapanmış 15m mumlarla yürüt; MAXO okumanın hepsi sonuçlanınca tur KAPANDI (net 0) ya da VOID. */
  ilerlet(sabitler, tur, mumlar): KalipAdimi<RejimTurDurumu> {
    const s = rejimSabitleri(sabitler)
    const ilk = mumlar[0]
    if (ilk) {
      if (tur.sonIslenenMumMs !== null) {
        if (ilk.openTime !== tur.sonIslenenMumMs + s.IVMS) throw new RangeError('rejim: 15m mum boşluğu')
      } else if (ilk.openTime > Math.min(...tur.durumVerisi.okumalar.map((z) => z.winStart))) {
        throw new RangeError('rejim: pencerenin ilk mumu yok')
      }
    }
    const d = durumKopyasi(tur.durumVerisi)
    for (const m of mumlar) rejimMumuIsle(s, d.okumalar, m)
    const son = rejimTurSonu(s, d.okumalar)
    return son ? turSonucu(s, d, son) : { durum: tur.durum, dolumlar: [], durumVerisi: d }
  },

  /**
   * Sefer = 1 tur (KARAR 39): tur KAPANDI ya da VOID olunca sefer BITTI — VOID'li tur da seferi bitirir
   * (karne yazılır, rozet VOID, seri yok); yeni okuma yeni seferle (PİYASAYI YENİDEN OKU).
   */
  seferTamamMi: (turlar) => turlar.length > 0 && turlar.every((t) => TERMINAL_TUR_DURUMLARI.has(t.durum)),

  /** 4a: okuması var, açık okuması yok → uyur (`rejimMumuIsle` yalnız açık okumayı yürütür; kısmi VOID de öyle). */
  uykuda: (_s, d) => d.okumalar.length > 0 && !d.okumalar.some(rejimAcikMi),

  /**
   * KARAR 140: mum hattı `eksikMumMs` mumunun kaydını alamadı → yalnız penceresi o mumu taşıyan açık okuma VOID,
   * imleç o mumu geçer (`ilerlet` sürekliliği bozulmaz). Mum turun sıradaki mumu değilse ya da ayrıntı 15m mum
   * boşluğu değilse null → motor bütün turu VOID eder.
   */
  kismiVoid(sabitler, tur, neden, ayrinti) {
    const s = rejimSabitleri(sabitler)
    const g = ayrinti.eksikMumMs
    if (typeof g !== 'number' || !Number.isSafeInteger(g) || g % s.IVMS !== 0) return null
    if (tur.sonIslenenMumMs !== null) {
      if (g !== tur.sonIslenenMumMs + s.IVMS) return null
    } else if (g > Math.min(...tur.durumVerisi.okumalar.map((z) => z.winStart))) {
      return null // pencerenin ilk mumu işlenmeden ilerisi atlanamaz
    }
    const d = durumKopyasi(tur.durumVerisi)
    rejimKismiVoid(s, d.okumalar, g, neden)
    const son = rejimTurSonu(s, d.okumalar)
    const adim = son ? turSonucu(s, d, son, son === 'VOID' ? { void: neden, ...ayrinti } : {}) : { durum: tur.durum, dolumlar: [], durumVerisi: d }
    return { adim, sonIslenenMumMs: g }
  },
}
