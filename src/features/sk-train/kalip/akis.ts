/**
 * TRAIN · KALIP `akis` — P18 · S-P18-0 İSKELET (2026-11-07)
 * `P18-PLAN-2026-11-06.md` §3 Dalga 0 + §6 S15 (KARAR 151): ad çifti. `akis` adı
 * Server'a girdiği an iOS `sk_train_guard` T7 aynı adı ister; iOS `.akis`
 * vakası (I-P18a-0) bu commit'le aynı saatte iner. P15 `sikisma` · P16 `itki` · P17 `kabul-ret` emsali.
 *
 * Bu dosya yalnız adı taşır: her bağ 400 `INVALID_DECISION` (tur açılmaz,
 * karar alınmaz, mum işlenmez). Kayıttaki eki `seferTanimi` null döner →
 * ders HAZIR DEĞİL, listede yok. Kural S-P18-2'de; fark okuyucu (S-P18-M) `mum.service.ts`'te adsız durur.
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok.
 */
import type { Mum } from '../../market/klines.service'
import { KLINE_ARALIK_MS } from '../../market/klines.schema'
import { wilderAtr } from '../atr'
import type { FarkMumu } from '../mum.service'
import { TrainHatasi, sayiSabiti, type DersSabitleri, type TrainKalibi } from '../kalip.arayuz'

const henuzYok = (): never => {
  throw new TrainHatasi('INVALID_DECISION', 'Lesson pattern is not ready', { kalip: 'akis' })
}

export const akisKalibi: TrainKalibi<never, never> = {
  id: 'akis',
  canliFiyatGerekir: false,
  dogrula: henuzYok,
  ac: henuzYok,
  ilerlet: henuzYok,
}

// ─── S-P18-2 · SAF ÖLÇÜ (P18-PLAN §3 «Kural» · pilot measureWin :494 · readOf :502 · lazy :747 · bandOf :752) ──────────
// Ders sabitleri tek kaynaktan (`p18.json`, C-P18; plan K6); uydurma sabit yok. Kline dizgileri yalnız ölçüde sayıya çevrilir
// (K3 kesin eşitlik kaynakta: S-P18-M okuyucusu dizgiyi korur).


export const AKIS_OKUMA_KODLARI = ['H', 'A', 'D', 'B'] as const
export type AkisOkumaKodu = (typeof AKIS_OKUMA_KODLARI)[number]

export interface AkisSabitleri {
  aralik: '15m'
  winMs: number
  iv1Ms: number
  atrN: number
  atrLook: number
  dFlat: number
  pFlat: number
  kararMs: number
  tur: number
  dueMs: number
  tryMax: number
  retryMs: number
  tryMs: number
  semboller: string[]
  okumalar: AkisOkumaKodu[]
  tembelSirasi: AkisOkumaKodu[]
  piyasaPenceresi: number
}

function akisTamsayi(s: DersSabitleri, ad: string, enAz: number): number {
  const v = sayiSabiti(s, ad)
  if (!Number.isInteger(v) || v < enAz) throw new RangeError(`akis: ${ad} ≥ ${enAz} tamsayı olmalı (${v})`)
  return v
}
function akisMetin(s: DersSabitleri, ad: string): string {
  const v = s[ad]
  if (!v || typeof v.deger !== 'string' || !v.deger) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return v.deger
}
function okumaListesi(s: DersSabitleri, ad: string): AkisOkumaKodu[] {
  const l = akisMetin(s, ad).split(',')
  if (l.length !== AKIS_OKUMA_KODLARI.length || [...l].sort().join() !== [...AKIS_OKUMA_KODLARI].sort().join()) throw new RangeError(`akis: ${ad} dört okumanın sırası olmalı (${l.join()})`)
  return l as AkisOkumaKodu[]
}

/** Ders sabitlerini oku + denetle (eksik/bozuk → RangeError; plan §3 «Ders sabitleri»). */
export function akisSabitleri(s: DersSabitleri): AkisSabitleri {
  if (akisMetin(s, 'IV') !== '15m' || akisMetin(s, 'IV1') !== '1m') throw new RangeError('akis: IV 15m · IV1 1m olmalı')
  const winMs = akisTamsayi(s, 'WIN_MS', 1)
  if (winMs !== KLINE_ARALIK_MS['15m']) throw new RangeError(`akis: WIN_MS ≠ 15m (${winMs})`)
  const oran = (ad: string) => {
    const v = sayiSabiti(s, ad)
    if (!(v > 0 && v < 1)) throw new RangeError(`akis: ${ad} (0, 1) olmalı (${v})`)
    return v
  }
  const semboller = akisMetin(s, 'SYMS').split(',')
  if (!semboller.length || semboller.some((x) => !/^[A-Z0-9]{2,20}$/.test(x)) || new Set(semboller).size !== semboller.length) throw new RangeError('akis: SYMS bozuk')
  const atrN = akisTamsayi(s, 'ATR_N', 1)
  return {
    aralik: '15m', winMs, iv1Ms: KLINE_ARALIK_MS['1m'],
    atrN, atrLook: akisTamsayi(s, 'ATR_LOOK', atrN + 1),
    dFlat: oran('D_FLAT'), pFlat: oran('P_FLAT'),
    kararMs: akisTamsayi(s, 'CALL_S', 1) * 1000,
    tur: akisTamsayi(s, 'ROUND', 1),
    dueMs: akisTamsayi(s, 'DUE_MS', 0),
    tryMax: akisTamsayi(s, 'TRY_MAX', 1), retryMs: akisTamsayi(s, 'RETRY_MS', 1), tryMs: akisTamsayi(s, 'TRY_MS', 1),
    semboller,
    okumalar: okumaListesi(s, 'READS'),
    tembelSirasi: okumaListesi(s, 'TEMBEL_SIRASI'),
    piyasaPenceresi: akisTamsayi(s, 'PIYASA_PENCERESI', 1),
  }
}

const sayi = (x: string) => Number(x)
const mumaCevir = (m: FarkMumu, ivMs: number): Mum => ({ openTime: m.acilisMs, open: sayi(m.o), high: sayi(m.h), low: sayi(m.l), close: sayi(m.c), volume: sayi(m.hacim), closeTime: m.acilisMs + ivMs - 1 })

/**
 * W'nin aralık birimi (pilot `atrFor`): W'dan önceki `ATR_LOOK` kapanmış 15m mum, son mum W − WIN_MS, ardışık; Wilder ATR(ATR_N).
 * Eksik / delikli / sıfır → null (ATMAZ).
 */
export function akisAtr(c: Pick<AkisSabitleri, 'winMs' | 'atrN' | 'atrLook'>, mumlar15: readonly FarkMumu[], W: number): number | null {
  const k = mumlar15.filter((m) => m.acilisMs < W).slice(-c.atrLook)
  if (k.length < c.atrLook || k[k.length - 1]!.acilisMs !== W - c.winMs) return null
  for (let i = 1; i < k.length; i++) if (k[i]!.acilisMs - k[i - 1]!.acilisMs !== c.winMs) return null
  try {
    const atr = wilderAtr(k.map((m) => mumaCevir(m, c.winMs)), c.atrN)
    return atr && atr > 0 ? atr : null
  } catch {
    return null
  }
}

/** Okuma (pilot `readOf`): itiş = |dX| ≥ D_FLAT ? sign : 0 · fiyat = |pX| ≥ P_FLAT ? sign : 0; itiş 0 → B · aynı → H · fiyat 0 → A · aksi → D. */
export function akisOkuma(c: Pick<AkisSabitleri, 'dFlat' | 'pFlat'>, pX: number, dX: number): AkisOkumaKodu {
  const dd = Math.abs(dX) >= c.dFlat ? Math.sign(dX) : 0
  const pd = Math.abs(pX) >= c.pFlat ? Math.sign(pX) : 0
  if (!dd) return 'B'
  if (pd === dd) return 'H'
  if (!pd) return 'A'
  return 'D'
}

export interface AkisOlcusu {
  o: number; c: number; v: number; tb: number
  alinan: number; satilan: number
  dX: number; pX: number; atr: number
  okuma: AkisOkumaKodu
  /** W'nin 15 × 1m şeridi: dakika açılışı + pencere başından birikimli Σ(alınan_i − satılan_i). */
  seri: Array<{ dakikaMs: number; birikimli: number }>
}

/**
 * W'nin ölçüsü (pilot `measureWin`, kline kaynağıyla; plan §3 «Ölçü»). 15m mum W + 15 × 1m (W…W+14 dk, ardışık) + ATR.
 * **v = 0 → null** (pilot: işlem yoksa ölçü yok, kart bekler — d1 K3). 1m eksik/kayık ya da ATR null → null. ATMAZ.
 */
export function akisOlc(c: Pick<AkisSabitleri, 'winMs' | 'iv1Ms' | 'dFlat' | 'pFlat'>, W: number, mum15: FarkMumu | null, mumlar1: readonly FarkMumu[], atr: number | null): AkisOlcusu | null {
  const adet = c.winMs / c.iv1Ms
  if (!mum15 || mum15.acilisMs !== W || atr === null || !(atr > 0)) return null
  if (mumlar1.length !== adet || mumlar1.some((m, i) => m.acilisMs !== W + i * c.iv1Ms)) return null
  const v = sayi(mum15.hacim), tb = sayi(mum15.takerAlis)
  if (!(v > 0) || !(tb >= 0) || tb > v) return null
  const o = sayi(mum15.o), cl = sayi(mum15.c)
  const alinan = tb, satilan = v - tb
  const dX = (alinan - satilan) / (alinan + satilan) // vektör formülü (C-P18 `formul.olcu`), pilot d/(buy+sell) ile float-birebir
  const pX = (cl - o) / atr
  let birikimli = 0
  const seri = mumlar1.map((m) => {
    const a = sayi(m.takerAlis)
    birikimli += a - (sayi(m.hacim) - a) // alınan_i − satılan_i (vektör `formul.serit`, pilot buy − sell)
    return { dakikaMs: m.acilisMs, birikimli }
  })
  return { o, c: cl, v, tb, alinan, satilan, dX, pX, atr, okuma: akisOkuma(c, pX, dX), seri }
}

/** Kilitten ÖNCE çizilen bantlar (pilot `bandOf`): fiyat o ± P_FLAT·ATR · fark ± D_FLAT·v (girdiler açık, d1 K4). */
export function akisBant(c: Pick<AkisSabitleri, 'dFlat' | 'pFlat'>, o: Pick<AkisOlcusu, 'o' | 'atr' | 'v'>) {
  return { fiyatAlt: o.o - c.pFlat * o.atr, fiyatUst: o.o + c.pFlat * o.atr, farkAlt: -c.dFlat * o.v, farkUst: c.dFlat * o.v }
}

/**
 * Kart açılışında W (d1 E2; sunucu saatinden): F = oluşan pencere; `simdi − F ≤ DUE_MS` ise yeni kapanan pencere (F − WIN),
 * değilse oluşan (F). İstemci W yollayamaz.
 */
export function akisAcilisPenceresi(c: Pick<AkisSabitleri, 'winMs' | 'dueMs'>, simdiMs: number): { W: number; kapandi: boolean } {
  const F = Math.floor(simdiMs / c.winMs) * c.winMs
  return simdiMs - F <= c.dueMs ? { W: F - c.winMs, kapandi: true } : { W: F, kapandi: false }
}

/**
 * Hüküm gizliliği (d1 E2 + K4): W'nin hükmü (okuma · dX · pX · İSABET) yalnız kapanış + DUE_MS geçmişse VE bu seferde W'nin
 * etkin kartı (PENCERE · KAYIT · CAGRI) yoksa açılır — üç sembolde birden (sembolden bağımsız).
 */
export function akisHukumAcikMi(c: Pick<AkisSabitleri, 'winMs' | 'dueMs'>, W: number, simdiMs: number, etkinKartPencereleri: ReadonlySet<number>): boolean {
  return simdiMs >= W + c.winMs + c.dueMs && !etkinKartPencereleri.has(W)
}

/**
 * Tembel seçim (pilot `lazy`): sayılan kartlarda en sık ölçülen okuma, eşitlikte `TEMBEL_SIRASI` önce gelen; isabeti = o okumanın
 * sayısı. Sayılan yoksa null. `kazandi = isabet > tembel.isabet` (katı).
 */
export function akisTembel(c: Pick<AkisSabitleri, 'tembelSirasi'>, sayilanOkumalar: readonly AkisOkumaKodu[]): { okuma: AkisOkumaKodu; isabet: number } | null {
  if (!sayilanOkumalar.length) return null
  const n = Object.fromEntries(c.tembelSirasi.map((p) => [p, sayilanOkumalar.filter((x) => x === p).length])) as Record<AkisOkumaKodu, number>
  const p = c.tembelSirasi.reduce((a, b) => (n[b] > n[a] ? b : a), c.tembelSirasi[0]!)
  return { okuma: p, isabet: n[p] }
}
