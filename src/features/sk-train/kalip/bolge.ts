/**
 * TRAIN · KALIP `bolge` (ALGI) — P04 destek/direnç bölgesi (TS-2d, 2026-10-02).
 * TRAIN-MIMARI-NOTU §3.6 satırı: "çizilen bölgeyi 24 saat izler (EXPIRE),
 * dokunuş/kırılımı gerçek mumla puanlar · dolum YOK (ücret yok) · seri: bölgeyi
 * oyuncu çizdiyse evet". Kural pilottan BİREBİR
 * (`icerik/pilotlar/P04-T013-destek-direnc.html`; DERSLER KARAR 10 — ders
 * değişmez): `shape` · `judge` · `countTurns` · `lockDraft` · `onPrice` ·
 * `onClose` · `catchUp` · `renderF4` · `renderF5` · `sentence`. Vektör =
 * pilotun kendi fonksiyonları başsız Chrome'da gerçek mumlarla
 * (`tests/sk/train/vektorler/p04.json`).
 *
 * Bilerek yapılan iki tanım düzeltmesi (kural aynı):
 *  1. ATR = Wilder ATR(14), son NK kapanmış 5m mum (`atr.ts`, DERSLER KARAR 34).
 *     Pilot SMA14 alıyor ve oluşan mumu da katıyordu (`AT5HM347` kullanım 96);
 *     vektörde SMA sonucu ayrı alan (`pilotSma`).
 *  2. Fiyat yolu YALNIZ KAPANMIŞ 1m mumdan (§3.6 "kapanmamış mum karar
 *     vermez"): pilotun sayfa kapalıyken kullandığı kuralın aynısı (`catchUp`,
 *     `FK5W04H5`) — yeşil o→l→h→c, kırmızı o→h→l→c; damga +1 ms · +20 sn ·
 *     +40 sn · +59,998 sn. 5m kapanışı 1m'den türetilir (5m kapanışı = o 5m'nin
 *     son 1m kapanışı; vektör penceresinde 363/363 ölçüldü). Sunucu oyuncu
 *     yokken de her kapanmış mumu işler (KARAR 5); pilotun 26 saatlik boşluk
 *     sınırı (`CATCH_MAX`) tarayıcının getirme sınırıdır, kural değil →
 *     sabitte durur, kalıp okumaz.
 *
 * Tur = pilotun ROUND'u: 3 bölge (`round = ceil(n/3)`); 3 bölge de puanlanınca
 * ya da süresi dolunca tur KAPANDI (pilot "Round close · DAILY STREAK").
 * Açık bölge sınırı MAXZ sefer genelindedir (turlar üst üste binebilir) →
 * uç işleyicisi (`bolgeCiz`) seferdeki açık bölgeleri sayar. Dolum yok, ücret
 * yok (KARAR 3 son cümle, `UC4CREN8`), netP1x = 0; ders bakiyesi değişmez.
 * Bölge kaydının alan adları pilotun kendi adlarıdır (vektörle birebir).
 *
 * ⚠ SAF: DB/Redis/saat yok. ATR yalnız `atr.ts`'den.
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { ATR_KAYNAK_IZI, mumDizisiniDenetle, wilderAtr } from '../atr'
import {
  TERMINAL_TUR_DURUMLARI,
  AnlikDegistiHatasi,
  TrainHatasi,
  sayiSabiti,
  type BellekTur,
  type BellekTurMotoru,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAcilisi,
  type KalipAdimi,
  type TrainKalibi,
  type TurGorunumu,
} from '../kalip.arayuz'
import { TurAcGovdesiSemasi } from '../train.schema'
import { siraninTuru } from '../tur.atama'
import { sureSabitleri, yarimTurSuresi, type SureSabitDegerleri, type YarimTurSuresi } from './sure.tavani'

// ─── Sabitler (pilot :242 aynen; kaynak izi `kaynak-izi/kayit.json`) ─────────

/**
 * P04 ders sabitleri — pilotun sabit satırı birebir. Ders JSON'u (TS-3)
 * `sabitler`i bu adlar ve değerlerle taşır; kalıp yalnız gelen `sabitler`den okur.
 */
export const BOLGE_SABITLERI = {
  SYM: { deger: 'BTCUSDT', kaynakIzi: 'FKM9T2E7' },
  IV: { deger: '5m', kaynakIzi: 'EP02R34Y' },
  IVMS: { deger: 300000, kaynakIzi: 'EP02R34Y' },
  NK: { deger: 120, kaynakIzi: 'EP02R34Y' },
  K: { deger: 6, kaynakIzi: 'EP02R34Y' },
  AWAY: { deger: 1, kaynakIzi: 'EP02R34Y' },
  MAXZ: { deger: 3, kaynakIzi: 'EP02R34Y' },
  EXPIRE: { deger: 24 * 3600e3, kaynakIzi: 'EP02R34Y' },
  MINGAP: { deger: 0.25, kaynakIzi: 'EP02R34Y' },
  MINH: { deger: 0.1, kaynakIzi: 'EP02R34Y' },
  MAXH: { deger: 2, kaynakIzi: 'EP02R34Y' },
  TAPH: { deger: 0.25, kaynakIzi: 'EP02R34Y' },
  THIN: { deger: 0.35, kaynakIzi: 'EP02R34Y' },
  FAR: { deger: 4, kaynakIzi: 'EP02R34Y' },
  WIDE: { deger: 1.2, kaynakIzi: 'EP02R34Y' },
  CATCH_MAX: { deger: 26 * 3600e3, kaynakIzi: 'FK5W04H5' },
} as const satisfies DersSabitleri

/**
 * Pilot kodundaki kural literalleri (sabit satırında değil, fonksiyon gövdesinde).
 * Ayar değil algoritmanın parçası → kodda, kaynak izli.
 */
export const BOLGE_KURAL_LITERALLERI = {
  /** countTurns `m=.1*atrNow` — dönüşün bölgeye ±0,1 ATR payı (pilot :374; `EP02R34Y` kullanım 97). */
  DONUS_PAYI: { deger: 0.1, kaynakIzi: 'EP02R34Y' },
  /** Tur = 3 bölge: `round:Math.ceil(n/3)`, `rz.length===3` (pilot :398, :590; `EP02R34Y` kullanım 89). */
  TUR_BOYU: { deger: 3, kaynakIzi: 'EP02R34Y' },
  /** canDraw `kl.length>20` (pilot :394) — 20'den fazla mum yoksa çizim yok. */
  CIZIM_MUM_ESIGI: { deger: 20, kaynakIzi: 'EP02R34Y' },
  /** sentence: önceden 2+ dönüş (`turns>=2` / `turns<=1`) ve "en az 2 bölge" (pilot :616-624; `EP02R34Y` kullanım 92). */
  CUMLE_EN_AZ: { deger: 2, kaynakIzi: 'EP02R34Y' },
} as const

/** Fiyat yolu kuralı (pilot catchUp :314-316; `FK5W04H5` kullanım 93-94). */
export const BOLGE_YOL_KURALI = {
  aralik: '1m',
  aralikMs: 60000,
  /** Mum içi nokta damgaları: açılıştan +1 ms, +20 sn, +40 sn, +59,998 sn. */
  ofsetMs: [1, 20000, 40000, 59998],
  kaynakIzi: 'FK5W04H5',
} as const

/** Kalıbın kaynak izleri (ders JSON'u ve ⓘ için tek yer). */
export const BOLGE_KAYNAK_IZLERI = {
  kural: 'EP02R34Y',
  yol: 'FK5W04H5',
  ucretYok: 'UC4CREN8',
  atr: ATR_KAYNAK_IZI,
  akis: 'FKM9T2E7',
} as const

// ─── Tipler ──────────────────────────────────────────────────────────────────

export type BolgeTarafi = 'S' | 'R'
/**
 * Pilotun durum kodları: wait BEKLİYOR · eval PUANLANIYOR · held TUTTU · broken KIRILDI · flat TEPKİSİZ · expired SINANMADI ·
 * void VOID · VERİ YOK (pilot :266; KARAR 140 — yalnız kaydı eksik bölge, `bolgeKismiVoid`).
 */
export type BolgeDurumu = 'wait' | 'eval' | 'held' | 'broken' | 'flat' | 'expired' | 'void'

/** Bölge kaydı — alanlar pilotun `lockDraft`/`onPrice`/`onClose` alanları. */
export interface Bolge {
  id: string
  n: number
  round: number
  y0: number
  y1: number
  side: BolgeTarafi
  atr: number
  lockT: number
  lockP: number
  wAtr: number
  dAtr: number
  turns: number
  st: BolgeDurumu
  touchT?: number
  touchP?: number
  touchOpen?: number
  closes?: number
  best?: number
  resT?: number
  /** KARAR 140: VOID nedeni (motorun `neden`i) ve kaydı alınamayan 1m mumun açılışı; yalnız `void`te. */
  voidNeden?: string
  voidMs?: number
}

/**
 * S-P17-2: puan çekirdeğinin (`fiyatOlayi` · `kapanisOlayi`) okuduğu bölge alanları — P04'ün `turns`u (önceki dönüş sayımı)
 * çekirdeğe girmez; P17 `kabul-ret` kendi kaydını (okuma + kilit ölçüleri) bu tiple paylaşır. Yalnız tip (P04 JS çıktısı aynı).
 */
export type BolgeCekirdegi = Omit<Bolge, 'turns'>

export interface BolgeTurDurumu {
  bolgeler: Bolge[]
}

export interface BolgeSekli {
  y0: number
  y1: number
}

export type BolgeRetNedeni = 'MAXZ' | 'FIYATI_KAPSIYOR' | 'FIYATA_YAKIN'

export interface BolgeYargisi {
  side: BolgeTarafi
  gap: number
  wAtr: number
  dAtr: number
  turns: number
  ok: boolean
  neden: BolgeRetNedeni | null
}

/** Sunucunun tamamladığı karar (K): istemcinin çizimi + sunucu bağlamı. */
export interface BolgeKarari {
  id: string
  cizim: { a: number; b: number; dokunus: boolean }
  baglam: {
    /** Wilder ATR(14), son NK kapanmış 5m (KARAR 34). */
    atr: number
    /** Pilot countTurns — son NK kapanmış 5m mumda bölgeye denk gelen dönüş sayısı. */
    turns: number
    /** Seferde şu an açık (wait|eval) bölge sayısı — MAXZ sefer geneli. */
    aktif: number
    /** Seferdeki sıra (pilot `S.seq`). */
    n: number
    /** ATR'nin son kapanmış 5m mumunun açılışı (tazelik denetimi + kural açık). */
    atrMumMs: number
    mumSayisi: number
  }
}

// ─── Gövde şemaları ──────────────────────────────────────────────────────────

const fiyat = z.number().finite().positive()

/** İstemcinin gönderdiği TEK şey: çizim (sürükleme başı `a`, sonu `b`, dokunuş mu). */
export const BolgeCizimSemasi = z.object({ a: fiyat, b: fiyat, dokunus: z.boolean() }).strict()
/** `POST /sefer/:id/tur` gövdesinin `karar` alanı (istemci bağlam gönderemez: strict). */
export const BolgeGovdesiSemasi = z.object({ cizim: BolgeCizimSemasi }).strict()

const MumSemasi = z
  .object({
    openTime: z.number().int(),
    open: fiyat,
    high: fiyat,
    low: fiyat,
    close: fiyat,
    volume: z.number().finite().nonnegative(),
    closeTime: z.number().int(),
  })
  .strict()

/** Uç işleyicisinin kalıba verdiği ham karar (bağlamı SUNUCU doldurur). */
export const BolgeHamKarariSemasi = z
  .object({
    id: z.string().min(1).max(200),
    cizim: BolgeCizimSemasi,
    baglam: z
      .object({
        mumlar5m: z.array(MumSemasi).min(1).max(1000),
        aktif: z.number().int().min(0),
        n: z.number().int().min(1),
      })
      .strict(),
  })
  .strict()

// ─── Sabit okuma ─────────────────────────────────────────────────────────────

export interface BolgeSabitDegerleri {
  SYM: string
  IV: string
  IVMS: number
  NK: number
  K: number
  AWAY: number
  MAXZ: number
  EXPIRE: number
  MINGAP: number
  MINH: number
  MAXH: number
  TAPH: number
  THIN: number
  FAR: number
  WIDE: number
}

function metinSabiti(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string' || !s.deger) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return s.deger
}

/** Ders sabitlerini oku (yoksa hata — sabit uydurulmaz). */
export function bolgeSabitleri(sabitler: DersSabitleri): BolgeSabitDegerleri {
  const s = (ad: string) => sayiSabiti(sabitler, ad)
  const d: BolgeSabitDegerleri = {
    SYM: metinSabiti(sabitler, 'SYM'),
    IV: metinSabiti(sabitler, 'IV'),
    IVMS: s('IVMS'), NK: s('NK'), K: s('K'), AWAY: s('AWAY'), MAXZ: s('MAXZ'), EXPIRE: s('EXPIRE'),
    MINGAP: s('MINGAP'), MINH: s('MINH'), MAXH: s('MAXH'), TAPH: s('TAPH'), THIN: s('THIN'), FAR: s('FAR'), WIDE: s('WIDE'),
  }
  if (d.IVMS % BOLGE_YOL_KURALI.aralikMs !== 0) throw new RangeError('bolge: IVMS 1m katı olmalı (5m kapanışı 1m yolundan türetilir)')
  return d
}

// ─── Pilot fonksiyonları (birebir; aritmetik sırası korunur) ─────────────────

/** pilot `shape(a,b,tap)` :380 */
export function bolgeSekli(s: Pick<BolgeSabitDegerleri, 'MINH' | 'MAXH' | 'TAPH'>, atr: number, a: number, b: number, dokunus: boolean): BolgeSekli {
  const A = atr
  let y0 = Math.min(a, b)
  let y1 = Math.max(a, b)
  if (dokunus || y1 - y0 < s.MINH * A) {
    y0 = a - (s.TAPH * A) / 2
    y1 = a + (s.TAPH * A) / 2
  }
  if (y1 - y0 > s.MAXH * A) {
    if (b >= a) {
      y0 = a
      y1 = a + s.MAXH * A
    } else {
      y1 = a
      y0 = a - s.MAXH * A
    }
  }
  return { y0, y1 }
}

/** pilot `countTurns(y0,y1)` :373 — iki yanında 2'şer mum olan tepe/dip, bölgeye ±0,1 ATR. */
export function donusSay(mumlar: readonly Mum[], atr: number, y0: number, y1: number): number {
  const m = BOLGE_KURAL_LITERALLERI.DONUS_PAYI.deger * atr
  let n = 0
  for (let i = 2; i < mumlar.length - 2; i++) {
    const c = mumlar[i]!, a = mumlar[i - 1]!, b = mumlar[i - 2]!, d = mumlar[i + 1]!, e = mumlar[i + 2]!
    if (c.high > a.high && c.high > b.high && c.high >= d.high && c.high >= e.high && c.high >= y0 - m && c.high <= y1 + m) n++
    if (c.low < a.low && c.low < b.low && c.low <= d.low && c.low <= e.low && c.low >= y0 - m && c.low <= y1 + m) n++
  }
  return n
}

/** pilot `judge(d)` :386 — `aktif` seferdeki açık bölge sayısı, `turns` sunucu sayımı. */
export function bolgeYargisi(s: Pick<BolgeSabitDegerleri, 'MAXZ' | 'MINGAP'>, atr: number, fiyatAn: number, d: BolgeSekli, aktif: number, turns: number): BolgeYargisi {
  const A = atr
  const side: BolgeTarafi = (d.y0 + d.y1) / 2 < fiyatAn ? 'S' : 'R'
  const gap = side === 'S' ? fiyatAn - d.y1 : d.y0 - fiyatAn
  let neden: BolgeRetNedeni | null = null
  if (aktif >= s.MAXZ) neden = 'MAXZ'
  else if (gap <= 0) neden = 'FIYATI_KAPSIYOR'
  else if (gap < s.MINGAP * A) neden = 'FIYATA_YAKIN'
  return { side, gap, wAtr: (d.y1 - d.y0) / A, dAtr: gap / A, turns, ok: !neden, neden }
}

const aktifMi = (z: Bolge) => z.st === 'wait' || z.st === 'eval'
/** VOID sınanmış sayılmaz (oranlara girmez, pilot :188 «Puan yok, oranlara girmez»); bitmiş sayılır (`aktifMi` değil). */
const sinandiMi = (z: Bolge) => z.st === 'held' || z.st === 'broken' || z.st === 'flat'
const tutmadiMi = (z: Bolge) => z.st === 'broken' || z.st === 'flat'
const araBul = (z: BolgeCekirdegi, p: number) => (z.side === 'S' ? p - z.y1 : z.y0 - p)

export const bolgeAktifMi = aktifMi

/** 4c S-P04-SURE: yarım tur süre sabitleri (p04.json, kaynak izi SZGMA4E6) — `bolgeSabitleri` bunları İSTEMEZ. */
export const bolgeSureSabitleri = (sabitler: DersSabitleri): SureSabitDegerleri => sureSabitleri(sabitler, 'bolge')

/** 4c: aktif (`wait`/`eval`) bölge varken ya da bölge yokken null; sayaç son ÇİZİM anından (`lockT`). */
export function bolgeSureDurumu(t: SureSabitDegerleri, bolgeler: readonly Bolge[], simdiMs: number): YarimTurSuresi | null {
  return yarimTurSuresi(t, bolgeler.map((z) => ({ lockT: z.lockT, aktif: aktifMi(z) })), simdiMs)
}
export const bolgeSinandiMi = sinandiMi

/** pilot `onPrice(p,tm)` :269 — bölgeleri yerinde günceller; değişen var mı döner. */
export function fiyatOlayi(s: Pick<BolgeSabitDegerleri, 'IVMS' | 'AWAY' | 'EXPIRE'>, bolgeler: BolgeCekirdegi[], p: number, tm: number): boolean {
  let degisti = false
  for (const z of bolgeler) {
    if (tm <= z.lockT) continue
    if (z.st === 'wait') {
      if (tm - z.lockT > s.EXPIRE) {
        z.st = 'expired'
        z.resT = z.lockT + s.EXPIRE
        degisti = true
        continue
      }
      if (araBul(z, p) <= 0) {
        z.st = 'eval'
        z.touchT = tm
        z.touchP = p
        z.touchOpen = Math.floor(tm / s.IVMS) * s.IVMS
        z.closes = 0
        z.best = 0
        degisti = true
      }
    } else if (z.st === 'eval') {
      const mv = z.side === 'S' ? p - z.y1 : z.y0 - p
      if (mv > z.best!) {
        z.best = mv
        degisti = true
      }
      if (mv >= s.AWAY * z.atr) {
        z.st = 'held'
        z.resT = tm
        degisti = true
      }
    }
  }
  return degisti
}

/** Kapanan 5m mum (pilot `{t,c,T}`). */
export interface BesDakikaKapanisi {
  t: number
  c: number
  T: number
}

/** pilot `onClose(c)` :283 */
export function kapanisOlayi(s: Pick<BolgeSabitDegerleri, 'K'>, bolgeler: BolgeCekirdegi[], c: BesDakikaKapanisi): boolean {
  let degisti = false
  for (const z of bolgeler) {
    if (z.st !== 'eval' || c.t < z.touchOpen!) continue
    z.closes = z.closes! + 1
    degisti = true
    if (z.side === 'S' ? c.c < z.y0 : c.c > z.y1) {
      z.st = 'broken'
      z.resT = c.T
    } else if (z.closes >= s.K) {
      z.st = 'flat'
      z.resT = c.T
    }
  }
  return degisti
}

export type YolOlayi = { k: 'p'; t: number; p: number } | { k: 'c'; t: number; c: BesDakikaKapanisi }

/**
 * pilot `catchUp` :309 olay dizisi — YALNIZ kapanmış 1m mumlardan: her mumdan
 * dört fiyat noktası + 5m sınırında kapanış. Zamana göre artan; aynı anda
 * fiyat önce (pilot sıralaması). Mumlar 1m ve ardışık olmalı (sessiz boşluk yok).
 */
export function yolOlaylari(s: BolgeSabitDegerleri, mumlar: readonly Mum[]): YolOlayi[] {
  mumDizisiniDenetle(mumlar)
  const ofs = BOLGE_YOL_KURALI.ofsetMs
  const olaylar: YolOlayi[] = []
  for (const m of mumlar) {
    if (m.closeTime !== m.openTime + BOLGE_YOL_KURALI.aralikMs - 1) throw new RangeError(`bolge: 1m mum değil (${m.openTime})`)
    const sira = m.close >= m.open ? [m.open, m.low, m.high, m.close] : [m.open, m.high, m.low, m.close]
    for (let j = 0; j < 4; j++) olaylar.push({ k: 'p', t: m.openTime + ofs[j]!, p: sira[j]! })
    if ((m.closeTime + 1) % s.IVMS === 0) olaylar.push({ k: 'c', t: m.closeTime, c: { t: m.closeTime + 1 - s.IVMS, c: m.close, T: m.closeTime } })
  }
  return olaylar
}

/** Olayları bölgelere uygula (pilot catchUp'ın döngüsü). */
export function bolgeleriYurut(s: BolgeSabitDegerleri, bolgeler: Bolge[], mumlar: readonly Mum[]): boolean {
  let degisti = false
  for (const e of yolOlaylari(s, mumlar)) {
    if (e.k === 'p' ? fiyatOlayi(s, bolgeler, e.p, e.t) : kapanisOlayi(s, bolgeler, e.c)) degisti = true
  }
  return degisti
}

// ─── Karneler (pilot renderF4 / renderF5 / sentence; metin istemcide) ─────────

const yuzde = (a: number, b: number): number | null => (b ? Math.round((a / b) * 100) : null)
const ortalama = (a: readonly Bolge[], k: 'wAtr' | 'dAtr' | 'atr'): number | null =>
  a.length ? a.reduce((t, z) => t + z[k], 0) / a.length : null

export interface BolgeSatiri {
  ad: string
  side: BolgeTarafi
  wAtr: number
  dAtr: number
  turns: number
  st: BolgeDurumu
}

/** Tur karnesi — pilot `renderF4` sayıları (gösterim biçimi istemcide). */
export interface BolgeTurKarnesi {
  round: number
  cizilen: number
  puanlanan: number
  ulasilan: number
  tutan: number
  tutanSinananYuzde: number | null
  tutanCizilenYuzde: number | null
  /** Kilitteki ATR ortalaması ($). Pilot `atr>1` süzgeci (ÖRNEK bölgelerin birim ATR'sini dışlar) aynen. */
  kilitAtrOrt: number | null
  kapandi: boolean
  bolgeler: BolgeSatiri[]
}

export function bolgeTurKarnesi(bolgeler: readonly Bolge[]): BolgeTurKarnesi {
  const t = bolgeler.filter(sinandiMi)
  const h = t.filter((z) => z.st === 'held').length
  const puanlanan = bolgeler.filter((z) => !aktifMi(z)).length
  const atrlar = bolgeler.filter((z) => z.atr > 1)
  return {
    round: bolgeler[0]?.round ?? 0,
    cizilen: bolgeler.length,
    puanlanan,
    ulasilan: t.length,
    tutan: h,
    tutanSinananYuzde: yuzde(h, t.length),
    tutanCizilenYuzde: yuzde(h, bolgeler.length),
    kilitAtrOrt: ortalama(atrlar, 'atr'),
    kapandi: bolgeler.length === BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger && puanlanan === bolgeler.length,
    bolgeler: bolgeler.map((z) => ({ ad: z.side + z.n, side: z.side, wAtr: z.wAtr, dAtr: z.dAtr, turns: z.turns, st: z.st })),
  }
}

/** Sonuç cümlesi verisi (pilot `sentence`); metni istemci i18n'den kurar. */
export type BolgeCumlesi =
  | { tip: 'ince'; sayi: number; tutmayan: number; esik: number }
  | { tip: 'uzak'; sayi: number; esik: number }
  | { tip: 'kalin'; sayi: number; tutan: number; esik: number }
  | { tip: 'donus'; tutanDonuslu: number; donuslu: number; tutanBos: number; bos: number }
  | { tip: 'ozet'; tutan: number; sinanan: number; cizilen: number }

/** pilot `sentence(zs)` :614 — en çok iki cümle. */
export function bolgeCumleleri(s: BolgeSabitDegerleri, zs: readonly Bolge[]): BolgeCumlesi[] {
  const EN_AZ = BOLGE_KURAL_LITERALLERI.CUMLE_EN_AZ.deger
  const t = zs.filter(sinandiMi)
  const h = t.filter((z) => z.st === 'held').length
  const out: BolgeCumlesi[] = []
  const thin = t.filter((z) => z.wAtr < s.THIN)
  const thinF = thin.filter(tutmadiMi).length
  const far = zs.filter((z) => z.st === 'expired' && z.dAtr > s.FAR)
  const wide = t.filter((z) => z.wAtr > s.WIDE)
  const wideH = wide.filter((z) => z.st === 'held').length
  if (thin.length >= EN_AZ && thinF * 2 > thin.length) out.push({ tip: 'ince', sayi: thin.length, tutmayan: thinF, esik: s.THIN })
  else if (far.length >= EN_AZ) out.push({ tip: 'uzak', sayi: far.length, esik: s.FAR })
  else if (wide.length >= EN_AZ) out.push({ tip: 'kalin', sayi: wide.length, tutan: wideH, esik: s.WIDE })
  const A = t.filter((z) => z.turns >= EN_AZ)
  const B = t.filter((z) => z.turns <= EN_AZ - 1)
  if (A.length && B.length) {
    out.push({
      tip: 'donus',
      tutanDonuslu: A.filter((z) => z.st === 'held').length,
      donuslu: A.length,
      tutanBos: B.filter((z) => z.st === 'held').length,
      bos: B.length,
    })
  }
  if (!out.length) out.push({ tip: 'ozet', tutan: h, sinanan: t.length, cizilen: zs.length })
  return out.slice(0, 2)
}

/** Sefer karnesi — pilot `renderF5` (3 sınanmış bölgeden önce dürüst boş: `hazir=false`). */
export interface BolgeSeferKarnesi {
  hazir: boolean
  sinanan: number
  tutan: number
  ortBoyAtr: number | null
  ortAraAtr: number | null
  hicUlasilmadi: number
  kilitAtrOrt: number | null
  cumleler: BolgeCumlesi[]
}

export function bolgeSeferKarnesi(s: BolgeSabitDegerleri, zs: readonly Bolge[]): BolgeSeferKarnesi {
  const t = zs.filter(sinandiMi)
  return {
    hazir: t.length >= 3,
    sinanan: t.length,
    tutan: t.filter((z) => z.st === 'held').length,
    ortBoyAtr: ortalama(t, 'wAtr'),
    ortAraAtr: ortalama(t, 'dAtr'),
    hicUlasilmadi: zs.filter((z) => z.st === 'expired').length,
    kilitAtrOrt: ortalama(t.filter((z) => z.atr > 1), 'atr'),
    cumleler: bolgeCumleleri(s, zs),
  }
}

// ─── Veri boşluğu: bölge başına VOID (KARAR 140) ──────────────────────────────

/**
 * KARAR 140 · pilot :356 / :392-393 (KARAR 42 b): `g` açılışlı 1m mumun kaydı alınamadı. O dakikanın
 * fiyat olaylarından (`BOLGE_YOL_KURALI.ofsetMs`) en az biri kilidinden SONRA olan aktif bölge:
 *  · `wait` ve dakikanın kilitten sonraki ilk olayında süresi zaten dolmuş → `expired` (`fiyatOlayi`
 *    o olayda fiyata bakmadan aynısını yazardı: süre denetimi değmeden önce) — VOID değil;
 *  · öteki (`wait` · `eval`) → `void` + `voidNeden` + `voidMs`, `resT` = dakikanın sonu (pilot :356).
 * Sonuçlanmış bölgeye ve dakikadan sonra kilitlenmiş bölgeye dokunulmaz; tahmini sonuç yazılmaz.
 * Bölgeleri yerinde günceller; değişen var mı döner.
 */
export function bolgeKismiVoid(s: BolgeSabitDegerleri, bolgeler: Bolge[], g: number, neden: string): boolean {
  const { ofsetMs, aralikMs } = BOLGE_YOL_KURALI
  let degisti = false
  for (const z of bolgeler) {
    if (!aktifMi(z)) continue
    const ilk = ofsetMs.map((o) => g + o).find((tm) => tm > z.lockT)
    if (ilk === undefined) continue
    degisti = true
    if (z.st === 'wait' && ilk - z.lockT > s.EXPIRE) {
      z.st = 'expired'
      z.resT = z.lockT + s.EXPIRE
      continue
    }
    z.st = 'void'
    z.resT = g + aralikMs - 1
    z.voidNeden = neden
    z.voidMs = g
  }
  return degisti
}

// ─── Olay farkı: zil kaydı (R3-PLAN (c)) ─────────────────────────────────────

/** Bir bölgenin bir durum geçişi: `st` geçişin VARDIĞI durum (`eval` = değdi). */
export interface BolgeGecisi<Z extends BolgeCekirdegi = Bolge> {
  bolge: Z
  st: Exclude<BolgeDurumu, 'wait'>
}

/**
 * R3-PLAN (c): iki iç durum arasındaki bölge geçişleri, olay sırasıyla. Bir işlem birden çok mum
 * işleyebilir (geri dolum) → `wait`ten doğrudan sonuca varan bölge değdiyse (`touchT` yalnız
 * `fiyatOlayi`nin `wait → eval` adımında yazılır, silinmez) önce `eval` (değdi), sonra sonucu
 * verir; `wait → expired` ve değmeden `void` tek geçiştir. Öncekinde olmayan bölge `wait` sayılır
 * (`kararVer` bölgeyi `wait` ekler). Aynı durumda kalan bölge geçiş vermez.
 */
export function bolgeGecisleri<Z extends BolgeCekirdegi = Bolge>(onceki: readonly Z[], sonraki: readonly Z[]): BolgeGecisi<Z>[] {
  const eski = new Map(onceki.map((z) => [z.id, z]))
  const out: BolgeGecisi<Z>[] = []
  for (const z of sonraki) {
    const o = eski.get(z.id)
    const oSt = o?.st ?? 'wait'
    if (z.st === oSt) continue
    if (oSt === 'wait' && z.touchT !== undefined) out.push({ bolge: z, st: 'eval' })
    if (z.st !== 'wait' && z.st !== 'eval') out.push({ bolge: z, st: z.st })
  }
  return out
}

// ─── Kalıp ───────────────────────────────────────────────────────────────────

function kararHatasi(mesaj: string, ayrinti?: Record<string, unknown>): TrainHatasi {
  return new TrainHatasi('INVALID_DECISION', mesaj, ayrinti)
}

/** Tur 3 bölgeyle dolu → 400 `INVALID_DECISION {neden: 'TUR_DOLU'}` (`p04.ret.TUR_DOLU`). */
export function bolgeTurDoluHatasi(): TrainHatasi {
  return kararHatasi('Round is full', { neden: 'TUR_DOLU' })
}

/**
 * Blok 531-d1: açık tur dolu (3 bölge) ve seferin hedef turu da dolu mu — yani bu çizim
 * için yeni tur AÇILAMAZ. Koşul tur açışın 409 `hedef-tur` koşuluyla birebir
 * (`bitenTur + açık tur >= hedefTur`); sefer hâlâ açıkken oyuncuya «sefer bitti» değil
 * «tur dolu» denir. Sefer gerçekten kapandıysa 409 CAMPAIGN_CLOSED önce gelir (çağıran).
 */
export function bolgeTurDoluMu(g: { sonTurBolgeSayisi: number | null; hedefTur: number | null; bitenTur: number; acikTur: number }): boolean {
  return g.sonTurBolgeSayisi !== null && g.sonTurBolgeSayisi >= BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger
    && g.hedefTur !== null && g.bitenTur + g.acikTur >= g.hedefTur
}

/** ATR mumu tazelik: son kapanmış 5m, canlı fiyatın bulunduğu 5m'den hemen önceki olmalı. */
function atrTazeMi(s: BolgeSabitDegerleri, k: BolgeKarari, canli: CanliFiyat): boolean {
  return k.baglam.atrMumMs + s.IVMS === Math.floor(canli.zamanMs / s.IVMS) * s.IVMS
}

/** Bölgeyi kur (pilot `lockDraft`). Reddi `INVALID_DECISION` (neden kodlu) ya da `MARKET_OFFLINE`. */
function bolgeKilitle(s: BolgeSabitDegerleri, k: BolgeKarari, canli: CanliFiyat | null, kilitMs: number): Bolge {
  if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is unavailable')
  if (!atrTazeMi(s, k, canli)) throw new TrainHatasi('MARKET_OFFLINE', 'Candle history is stale', { atrMumMs: k.baglam.atrMumMs })
  const d = bolgeSekli(s, k.baglam.atr, k.cizim.a, k.cizim.b, k.cizim.dokunus)
  const j = bolgeYargisi(s, k.baglam.atr, canli.fiyat, d, k.baglam.aktif, k.baglam.turns)
  if (!j.ok) throw kararHatasi('Zone rejected', { neden: j.neden, gap: j.gap, wAtr: j.wAtr, dAtr: j.dAtr })
  const n = k.baglam.n
  return {
    id: k.id, n, round: siraninTuru(n, BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger), y0: d.y0, y1: d.y1, side: j.side,
    atr: k.baglam.atr, lockT: kilitMs, lockP: canli.fiyat, wAtr: j.wAtr, dAtr: j.dAtr, turns: j.turns, st: 'wait',
  }
}

function durumKopyasi(d: BolgeTurDurumu): BolgeTurDurumu {
  return { bolgeler: d.bolgeler.map((z) => ({ ...z })) }
}

export const bolgeKalibi: TrainKalibi<BolgeKarari, BolgeTurDurumu> = {
  id: 'bolge',
  canliFiyatGerekir: true,

  /** Ham kararı doğrula; ATR (Wilder) ve dönüş sayımını SUNUCU mumlarından kur. */
  dogrula(sabitler, karar) {
    const s = bolgeSabitleri(sabitler)
    const r = BolgeHamKarariSemasi.safeParse(karar)
    if (!r.success) throw kararHatasi('Invalid zone decision', { sorunlar: r.error.issues.map((i) => i.path.join('.')) })
    const mumlar = r.data.baglam.mumlar5m.slice(-s.NK)
    if (mumlar.length <= BOLGE_KURAL_LITERALLERI.CIZIM_MUM_ESIGI.deger) {
      throw new TrainHatasi('MARKET_OFFLINE', 'Not enough closed candles', { mum: mumlar.length })
    }
    let atr: number | null
    try {
      for (const m of mumlar) if (m.closeTime !== m.openTime + s.IVMS - 1) throw new RangeError('aralık')
      atr = wilderAtr(mumlar)
    } catch (e) {
      if (e instanceof RangeError) throw new TrainHatasi('MARKET_OFFLINE', 'Candle history is incomplete')
      throw e
    }
    if (atr === null || !(atr > 0)) throw new TrainHatasi('MARKET_OFFLINE', 'ATR is unavailable')
    const d = bolgeSekli(s, atr, r.data.cizim.a, r.data.cizim.b, r.data.cizim.dokunus)
    return {
      id: r.data.id,
      cizim: r.data.cizim,
      baglam: {
        atr,
        turns: donusSay(mumlar, atr, d.y0, d.y1),
        aktif: r.data.baglam.aktif,
        n: r.data.baglam.n,
        atrMumMs: mumlar[mumlar.length - 1]!.openTime,
        mumSayisi: mumlar.length,
      },
    }
  },

  ac(sabitler, karar, canli): KalipAcilisi<BolgeTurDurumu> {
    const s = bolgeSabitleri(sabitler)
    const z = bolgeKilitle(s, karar, canli, canli?.zamanMs ?? 0)
    return { durum: 'ACIK', sembol: s.SYM, aralik: BOLGE_YOL_KURALI.aralik, dolumlar: [], durumVerisi: { bolgeler: [z] } }
  },

  /** Açık tura bölge ekle (turun 2. ve 3. bölgesi). Aynı id ikinci kez gelirse no-op. */
  kararVer(sabitler, tur, karar, canli): KalipAdimi<BolgeTurDurumu> {
    const s = bolgeSabitleri(sabitler)
    const k = bolgeKalibi.dogrula(sabitler, karar)
    const onceki = tur.durumVerisi
    if (onceki.bolgeler.some((z) => z.id === k.id)) return { durum: tur.durum, dolumlar: [], durumVerisi: onceki }
    if (onceki.bolgeler.length >= BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger) throw bolgeTurDoluHatasi()
    // X57: bağlam (aktif · n) kilit dışında okundu; tur o arada bölge aldıysa anlık eskidir → motor tazeden kurar (500 değil).
    if (k.baglam.aktif < onceki.bolgeler.filter(aktifMi).length) throw new AnlikDegistiHatasi('bolge: sefer açık bölge sayısı turunkinden az')
    if (onceki.bolgeler.some((z) => z.n >= k.baglam.n)) throw new AnlikDegistiHatasi('bolge: sıra numarası alınmış')
    // İşlenmiş ufuk: turun son işlenen 1m mumu kilit anını geçtiyse kilit oraya kayar
    // (o olaylar öteki bölgelere uygulandı; yeni bölge onları görmez — pilotta lockT = son görülen tik).
    const ufuk = tur.sonIslenenMumMs === null ? -Infinity : tur.sonIslenenMumMs + BOLGE_YOL_KURALI.aralikMs - 1
    const z = bolgeKilitle(s, k, canli, Math.max(canli?.zamanMs ?? 0, ufuk))
    return { durum: 'ACIK', dolumlar: [], durumVerisi: { bolgeler: [...durumKopyasi(onceki).bolgeler, z] } }
  },

  /** Kapanmış 1m mumlarla yürüt; tur 3 bölgesi de puanlanınca KAPANDI (net 0, dolum yok). */
  ilerlet(sabitler, tur: TurGorunumu<BolgeKarari, BolgeTurDurumu>, mumlar): KalipAdimi<BolgeTurDurumu> {
    const s = bolgeSabitleri(sabitler)
    const ilk = mumlar[0]
    if (ilk) {
      if (tur.sonIslenenMumMs !== null) {
        if (ilk.openTime !== tur.sonIslenenMumMs + BOLGE_YOL_KURALI.aralikMs) throw new RangeError('bolge: 1m mum boşluğu')
      } else {
        const enErken = Math.min(...tur.durumVerisi.bolgeler.map((z) => z.lockT))
        if (ilk.openTime > Math.floor(enErken / BOLGE_YOL_KURALI.aralikMs) * BOLGE_YOL_KURALI.aralikMs) {
          throw new RangeError('bolge: kilit dakikasının mumu yok')
        }
      }
    }
    const d = durumKopyasi(tur.durumVerisi)
    bolgeleriYurut(s, d.bolgeler, mumlar)
    const karne = bolgeTurKarnesi(d.bolgeler)
    if (karne.kapandi) return { durum: 'KAPANDI', dolumlar: [], durumVerisi: d, netP1x: 0, sonuc: { ...karne, bolgeKayitlari: d.bolgeler } }
    return { durum: tur.durum, dolumlar: [], durumVerisi: d }
  },

  /**
   * KARAR 140: mum hattı `eksikMumMs` dakikasının kaydını alamadı → yalnız o dakikaya uzanan aktif
   * bölgeler VOID (`bolgeKismiVoid`), imleç o dakikayı geçer (sonraki mum `ilerlet` sürekliliğini
   * bozmaz). Tur 3 bölgeyle doluysa ve aktif bölge kalmadıysa: üçü de VOID → tur VOID, değilse
   * KAPANDI (net 0, `ilerlet` ile aynı sonuç). Dakika turun sıradaki mumu değilse (imleç geride ya
   * da ileride) ya da ayrıntı mum boşluğu değilse null → motor bütün turu VOID eder (önceki yol).
   */
  /** 4a: bölgesi var, aktif (`wait`/`eval`) bölgesi yok → uyur (`fiyatOlayi`/`kapanisOlayi` yalnız aktifi yürütür). */
  uykuda: (_s, d) => d.bolgeler.length > 0 && !d.bolgeler.some(aktifMi),

  kismiVoid(sabitler, tur, neden, ayrinti) {
    const g = ayrinti.eksikMumMs
    const ms = BOLGE_YOL_KURALI.aralikMs
    if (typeof g !== 'number' || !Number.isSafeInteger(g) || g % ms !== 0) return null
    if (tur.sonIslenenMumMs !== null) {
      if (g !== tur.sonIslenenMumMs + ms) return null
    } else {
      const enErken = Math.min(...tur.durumVerisi.bolgeler.map((z) => z.lockT))
      if (g > Math.floor(enErken / ms) * ms) return null // kilit dakikasının mumu işlenmeden ilerisi atlanamaz
    }
    const s = bolgeSabitleri(sabitler)
    const d = durumKopyasi(tur.durumVerisi)
    bolgeKismiVoid(s, d.bolgeler, g, neden)
    const karne = bolgeTurKarnesi(d.bolgeler)
    const sonuc = { ...karne, bolgeKayitlari: d.bolgeler }
    if (!karne.kapandi) return { adim: { durum: tur.durum, dolumlar: [], durumVerisi: d }, sonIslenenMumMs: g }
    if (d.bolgeler.every((z) => z.st === 'void')) {
      return { adim: { durum: 'VOID', dolumlar: [], durumVerisi: d, sonuc: { void: neden, ...ayrinti, ...sonuc } }, sonIslenenMumMs: g }
    }
    return { adim: { durum: 'KAPANDI', dolumlar: [], durumVerisi: d, netP1x: 0, sonuc }, sonIslenenMumMs: g }
  },
}

// ─── Uç işleyicisi (POST /sefer/:id/tur, kalip "bolge") — bellek içi motora karşı ──

export interface BolgeCizimIstegi {
  seferId: string
  /** HTTP gövdesi: `{ kalip: "bolge", karar: { cizim: { a, b, dokunus } } }` */
  govde: unknown
  canli: CanliFiyat | null
  /** Sunucu klines: son 5m mumlar (oluşan mum gelirse ayıklanır). */
  mumlar5m: readonly Mum[]
  /** Açık turları kilitten önce güncellemek için kapanmış 1m mumlar (pilot: çizim `ready` sonrası). */
  mumlar1m?: readonly Mum[]
  idemKey: string
}

export interface BolgeCizimSonucu {
  tur: BellekTur
  bolge: Bolge
  yeniTur: boolean
  tekrar: boolean
}

function bolgeTurlari(motor: BellekTurMotoru, seferId: string): BellekTur[] {
  return [...motor.turlar.values()].filter((t) => t.seferId === seferId && t.kalip === 'bolge').sort((a, b) => a.sira - b.sira)
}

const turBolgeleri = (t: BellekTur): Bolge[] => (t.durumVerisi as BolgeTurDurumu | null)?.bolgeler ?? []

/**
 * Oyuncu bir bölge çizer. Sunucu turu seçer (son tur 3 bölgeden azsa ona
 * eklenir, değilse yeni tur açılır — istemci tur hesabı yapmaz, §3.11), açık
 * turları kapanmış 1m mumla günceller, MAXZ'yi sefer genelinde sayar, ATR'yi
 * kapanmış 5m mumdan kurar. Aynı `idemKey` ikinci kez gelirse ilk bölge döner.
 */
export function bolgeCiz(motor: BellekTurMotoru, g: BolgeCizimIstegi): BolgeCizimSonucu {
  const zarf = TurAcGovdesiSemasi.safeParse(g.govde)
  if (!zarf.success || zarf.data.kalip !== 'bolge') throw kararHatasi('Invalid zone body')
  const govde = BolgeGovdesiSemasi.safeParse(zarf.data.karar)
  if (!govde.success) throw kararHatasi('Invalid zone body', { sorunlar: govde.error.issues.map((i) => i.path.join('.')) })

  const sefer = motor.seferler.get(g.seferId)
  if (!sefer) throw new RangeError(`train: sefer yok: ${g.seferId}`)
  for (const t of bolgeTurlari(motor, g.seferId)) {
    const z = turBolgeleri(t).find((b) => b.id === g.idemKey)
    if (z) return { tur: t, bolge: z, yeniTur: false, tekrar: true }
  }
  if (sefer.durum !== 'ACIK') throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign is closed', { durum: sefer.durum })
  if (!g.canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is unavailable')

  if (g.mumlar1m?.length) {
    for (const t of bolgeTurlari(motor, g.seferId)) if (!TERMINAL_TUR_DURUMLARI.has(t.durum)) motor.mumlariIsle(t.id, g.mumlar1m, 'SUNUCU')
  }
  const turlar = bolgeTurlari(motor, g.seferId)
  const tumu = turlar.flatMap(turBolgeleri)
  const karar = {
    id: g.idemKey,
    cizim: govde.data.cizim,
    baglam: {
      mumlar5m: g.mumlar5m
        .filter((m) => m.closeTime < g.canli!.zamanMs)
        .map(({ openTime, open, high, low, close, volume, closeTime }) => ({ openTime, open, high, low, close, volume, closeTime })),
      aktif: tumu.filter(aktifMi).length,
      n: tumu.length + 1,
    },
  }
  const son = turlar[turlar.length - 1]
  const sonAcik = son && !TERMINAL_TUR_DURUMLARI.has(son.durum) ? son : null
  const acikTur = [...motor.turlar.values()].filter((t) => t.seferId === sefer.id && (t.durum === 'BEKLIYOR' || t.durum === 'ACIK')).length
  if (bolgeTurDoluMu({ sonTurBolgeSayisi: sonAcik ? turBolgeleri(sonAcik).length : null, hedefTur: sefer.hedefTur, bitenTur: sefer.bitenTur, acikTur })) {
    throw bolgeTurDoluHatasi()
  }
  if (son && !TERMINAL_TUR_DURUMLARI.has(son.durum) && turBolgeleri(son).length < BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger) {
    const tur = motor.kararVer(son.id, karar, g.canli)
    return { tur, bolge: turBolgeleri(tur).find((b) => b.id === g.idemKey)!, yeniTur: false, tekrar: false }
  }
  const tur = motor.turAc({ seferId: g.seferId, kalip: 'bolge', karar, canli: g.canli, idemKey: g.idemKey, oyuncuKarari: true })
  return { tur, bolge: turBolgeleri(tur).find((b) => b.id === g.idemKey)!, yeniTur: true, tekrar: false }
}
