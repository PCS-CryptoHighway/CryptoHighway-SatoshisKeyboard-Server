/**
 * TRAIN · KALIP `kabul-ret` (ALGI) — P17 «Accept or reject / Kabul ve ret» (S-P17-2, 2026-11-07).
 * `P17-PLAN-2026-11-06.md` §3 «Kural» + d1 (E1 · E2 · K1–K10) + d2. Kural pilottan BİREBİR
 * (`icerik/pilotlar/P17-T110-kabul-ret.html`; DERSLER KARAR 10): `hist` · `watr` · `judge` · `lockDraft` · `needs` ·
 * `catchUp` · `onPrice` · `onClose` · `expireTo` · `right` · `renderF4` · `renderF5` · `sentence`. Vektör = pilotun kendi
 * kodu başsız Chrome'da gerçek Binance kaydıyla (`tests/sk/train/vektorler/p17.json`, C-P17).
 *
 * Puan çekirdeği P04'ten içe aktarılır (S-P17-0b `Pick` tip daraltması): `bolgeSekli` (TAPH · MINH · MAXH) · `bolgeYargisi`
 * (MAXZ · kapsıyor · MINGAP) · `fiyatOlayi` (değme · dönme · süre) · `kapanisOlayi` (GEÇTİ · TEPKİSİZ). Sonuç ham değerleri
 * `bolge`nin aynısı: held = DÖNDÜ · broken = GEÇTİ · flat = TEPKİSİZ · expired = SINANMADI · void = VOID (söz `train:p17.*`).
 * `bolgeKismiVoid` ALINMAZ (d1 E1: dört nokta varsayımı) → `kabulRetKismiVoid` (yalnız eksik dakikaya uzanan bölge).
 *
 * Fiyat yolu (d1 · §4 S3): her kapanmış 1m mum; mum açık bir bölgenin yakın kenarına (bekleyen) ya da dönme eşiğine
 * (puanlanan) uzanıyorsa (`kabulRetIhtiyaci` = pilot `needs`) o dakikanın işlem kaydı (aggTrades) sırasıyla oynatılır
 * (`islemKaydiGerekir`; kilitten önceki işlem sayılmaz); uzanmıyorsa dokunuş yok → süre dolumu dakika başında, `best` mum
 * uçlarından (d1 K2). Boş işlem kaydı = «o dakikada işlem yok» (d1 K4, pilot VOID'den bilinçli sapma).
 * 1sa kapanışı (d1 E2): işlem kaydıyla oynatılan dakikada motor mumu vermez → kalıp son işlem fiyatını (`sonFiyat`)
 * tutar; girdi saat sınırını geçince o saatin kapanışı (`close` = sınırdan önceki son fiyat; Binance 1m/1sa `close` =
 * son işlem) ÖNCE `kapanisOlayi`'na gider (pilot ayrı 1sa seriden, dakikadan önce :382). Motor diff 0.
 *
 * Tur = 3 bölge (P04 `hedefTur 1`, sefer = tur); 3'ü de sonuçlanınca KAPANDI (`netP1x` 0, dolum ve ücret yok); üçü de
 * VOID ise tur VOID (KARAR 140, §4 S5). Kapanan tur seri/görev/sezon yazar, doğruluk yalnız karnede (KARAR 148, §4 S6).
 *
 * ⚠ SAF: DB/Redis/saat yok. ATR yalnız `atr.ts`'den.
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { KLINE_ARALIK_MS } from '../../market/klines.schema'
import { ATR_KAYNAK_IZI, wilderAtr } from '../atr'
import {
  AnlikDegistiHatasi,
  TrainHatasi,
  sayiSabiti,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAcilisi,
  type KalipAdimi,
  type KismiVoid,
  type TrainKalibi,
  type TurGorunumu,
} from '../kalip.arayuz'
import { KABUL_RET_OKUMALARI, KabulRetKarariSemasi } from '../train.schema'
import { siraninTuru } from '../tur.atama'
import {
  BOLGE_KURAL_LITERALLERI,
  bolgeSekli,
  bolgeYargisi,
  fiyatOlayi,
  kapanisOlayi,
  type BolgeCekirdegi,
  type BolgeDurumu,
  type BolgeSekli,
  type BolgeTarafi,
} from './bolge'
import { sureSabitleri, yarimTurSuresi, type SureSabitDegerleri, type YarimTurSuresi } from './sure.tavani'

// ─── Sabitler ────────────────────────────────────────────────────────────────

export const KABUL_RET_KAYNAK_IZLERI = { kural: 'EP3Z3395', akis: 'FKM9T2E7', atr: ATR_KAYNAK_IZI, bosSefer: 'SZGMA4E6' } as const

/** Pilot `(c.t+59999)` / `resT=c.t+59999` — 1m dakika (yol aralığı). */
const DAKIKA_MS = KLINE_ARALIK_MS['1m']
/** Tur boyu ve çizim mum eşiği P04 kuralıyla aynı (pilot `round=ceil(n/3)` :477 · `kl.length>20` :473). */
const TUR_BOYU = BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger
const CIZIM_MUM_ESIGI = BOLGE_KURAL_LITERALLERI.CIZIM_MUM_ESIGI.deger
/** Pilot `renderF5` `real = tAll.length >= 3` (:698) — ders karnesi ve cümle eşiği. */
export const KABUL_RET_KARNE_ESIGI = 3

export type KabulRetOkumasi = (typeof KABUL_RET_OKUMALARI)[number]

export interface KabulRetSabitDegerleri {
  SYM: string
  IV: string
  IVMS: number
  NK: number
  IV4: string
  IVMS4: number
  NK4: number
  K: number
  AWAY: number
  MAXZ: number
  EXPIRE: number
  MINGAP: number
  MINH: number
  MAXH: number
  TAPH: number
  FAR: number
  WICKY: number
  MANY: number
  ATRN: number
}

function metinSabiti(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string' || !s.deger) throw new RangeError(`kabul-ret: metin sabiti yok: ${ad}`)
  return s.deger
}

function aralikMs(iv: string): number {
  const ms = (KLINE_ARALIK_MS as Record<string, number | undefined>)[iv]
  if (!ms) throw new RangeError(`kabul-ret: aralık tanımsız: ${iv}`)
  return ms
}

/** Ders sabitlerini oku (yoksa RangeError — sabit uydurulmaz). `IVMS` `IV` ile, `IV4` 4h; ikisi de 1m katı. */
export function kabulRetSabitleri(sabitler: DersSabitleri): KabulRetSabitDegerleri {
  const s = (ad: string) => sayiSabiti(sabitler, ad)
  const IV = metinSabiti(sabitler, 'IV')
  const IV4 = metinSabiti(sabitler, 'IV4')
  const d: KabulRetSabitDegerleri = {
    SYM: metinSabiti(sabitler, 'SYM'), IV, IVMS: s('IVMS'), NK: s('NK'), IV4, IVMS4: aralikMs(IV4), NK4: s('NK4'),
    K: s('K'), AWAY: s('AWAY'), MAXZ: s('MAXZ'), EXPIRE: s('EXPIRE'), MINGAP: s('MINGAP'), MINH: s('MINH'), MAXH: s('MAXH'),
    TAPH: s('TAPH'), FAR: s('FAR'), WICKY: s('WICKY'), MANY: s('MANY'), ATRN: s('ATRN'),
  }
  if (d.IVMS !== aralikMs(IV)) throw new RangeError('kabul-ret: IVMS ≠ IV')
  if (d.IVMS % DAKIKA_MS !== 0 || d.IVMS4 % d.IVMS !== 0) throw new RangeError('kabul-ret: aralıklar 1m katı olmalı')
  for (const ad of ['NK', 'NK4', 'K', 'MAXZ', 'ATRN'] as const) if (!Number.isInteger(d[ad]) || d[ad] < 1) throw new RangeError(`kabul-ret: ${ad} pozitif tamsayı olmalı`)
  return d
}

export const kabulRetSureSabitleri = (sabitler: DersSabitleri): SureSabitDegerleri => sureSabitleri(sabitler, 'kabul-ret')

// ─── Tipler ──────────────────────────────────────────────────────────────────

/** Pilot `hist` (:277-289) çıktısı: `n` bölgeye giren mum (`inK`) · `visits` · `closes` (kapanışı bölgede) · `wick` payı. */
export interface KabulHist {
  n: number
  visits: number
  closes: number
  wick: number | null
}

/** Kilit ölçüleri (D7 a: yalnız kilitten SONRA görünür). */
export interface KabulRetOlcu {
  fitil: number | null
  govde1: number
  govde4: number
  ziyaret: number
  inK: number
}

/** Bölge kaydı: P04 çekirdek alanları (pilot adları) + okuma, kilit ölçüleri, doğru okuma. */
export interface KabulRetBolgesi extends BolgeCekirdegi {
  okuma: KabulRetOkumasi
  ol: KabulRetOlcu
  /** Pilot `right(z)` sonuç anında: RET ∧ held · KABUL ∧ (broken ∨ flat) → true; tersi false; sınanmadı/VOID/sürüyor null. */
  dogru: boolean | null
}

export interface KabulRetTurDurumu {
  bolgeler: KabulRetBolgesi[]
  /** d1 E2: son girdinin (mum ya da işlem) fiyatı ve anı — gecikmeli 1sa kapanışın kaynağı; mum boşluğundan sonra null. */
  sonFiyat: number | null
  sonFiyatMs: number | null
  /** En son uygulanan 1sa kapanışının açılışı (aynı saat iki kez kapanmaz). */
  kapanisSaati: number | null
  /** Süre dolumunun (`expireTo`) uygulandığı son dakikanın açılışı (dakika başına bir kez). */
  dakikaMs: number | null
  /** Orkestra 11-07 Q2: son kilidin ATR'si ve o ATR'nin son kapanmış 1h açılışı — ATR o saat boyunca değişmez. */
  kilitAtr: { deger: number; saatMs: number } | null
}

/** Sunucunun kurduğu iç karar: istemcinin çizimi + okuma + sunucu bağlamı (ölçüler kapanmış mumlardan). */
export interface KabulRetKarari {
  id: string
  cizim: { a: number; b: number; dokunus: boolean }
  okuma: KabulRetOkumasi
  baglam: {
    /** Wilder ATR(ATRN), son NK kapanmış 1h (KARAR 34; d1 K1: NK 119). */
    atr: number
    /** Son kapanmış 1h / 4h açılışı (tazelik). */
    atrMumMs: number
    mum4Ms: number
    aktif: number
    n: number
    ol: KabulRetOlcu
  }
}

const fiyat = z.number().finite().positive()
const HamMumSemasi = z
  .object({ openTime: z.number().int(), open: fiyat, high: fiyat, low: fiyat, close: fiyat, volume: z.number().finite().nonnegative(), closeTime: z.number().int() })
  .strict()
/** Uç işleyicisinin kalıba verdiği ham karar (bağlamı SUNUCU doldurur; oyuncunun gövdesi `KabulRetKarariSemasi`). */
export const KabulRetHamKarariSemasi = z
  .object({
    id: z.string().min(1).max(200),
    cizim: KabulRetKarariSemasi.shape.cizim,
    okuma: KabulRetKarariSemasi.shape.okuma,
    baglam: z
      .object({
        mumlar1h: z.array(HamMumSemasi).min(1).max(1000),
        mumlar4h: z.array(HamMumSemasi).min(1).max(1000),
        aktif: z.number().int().min(0),
        n: z.number().int().min(1),
      })
      .strict(),
  })
  .strict()

// ─── Pilot fonksiyonları (birebir) ───────────────────────────────────────────

/** pilot `hist(y0,y1,cs)` :277 — bölgeye giren kapanmış mumlar: ziyaret (art arda değen tek) · gövde kapanışı · fitil payı. */
export function kabulHist(y0: number, y1: number, mumlar: readonly Pick<Mum, 'open' | 'high' | 'low' | 'close'>[]): KabulHist {
  let tot = 0, body = 0, closes = 0, visits = 0, n = 0, inRun = false
  for (const c of mumlar) {
    const hit = c.high >= y0 && c.low <= y1
    if (!hit) {
      inRun = false
      continue
    }
    n++
    if (!inRun) visits++
    inRun = true
    const bl = Math.min(c.open, c.close), bh = Math.max(c.open, c.close)
    tot += Math.max(0, Math.min(c.high, y1) - Math.max(c.low, y0))
    body += Math.max(0, Math.min(bh, y1) - Math.max(bl, y0))
    if (c.close >= y0 && c.close <= y1) closes++
  }
  return { n, visits, closes, wick: tot > 0 ? (tot - body) / tot : null }
}

const aktifMi = (z: Pick<BolgeCekirdegi, 'st'>) => z.st === 'wait' || z.st === 'eval'
/** Pilot `isTested` :265. */
const sinandiMi = (z: Pick<BolgeCekirdegi, 'st'>) => z.st === 'held' || z.st === 'broken' || z.st === 'flat'
export const kabulRetAktifMi = aktifMi
export const kabulRetSinandiMi = sinandiMi

/** pilot `right(z)` :266 */
export function kabulRetDogruMu(z: Pick<KabulRetBolgesi, 'st' | 'okuma'>): boolean | null {
  return sinandiMi(z) ? (z.okuma === 'RET' ? z.st === 'held' : z.st !== 'held') : null
}

/**
 * pilot `needs(c, from)` :360 — `g` açılışlı 1m dakikasının uçları (`h`, `l`) açık bir bölgenin yakın kenarına (bekleyen) ya
 * da dönme eşiğine (puanlanan: kenar ± AWAY × ATR) uzanıyor mu; kilidi dakikanın sonundan önce olmayan bölge sayılmaz.
 */
export function kabulRetIhtiyaci(s: Pick<KabulRetSabitDegerleri, 'AWAY'>, bolgeler: readonly KabulRetBolgesi[], g: number, h: number, l: number): KabulRetBolgesi[] {
  return bolgeler.filter((z) => {
    if (g + DAKIKA_MS - 1 <= z.lockT) return false
    if (z.st === 'wait') return z.side === 'S' ? l <= z.y1 : h >= z.y0
    if (z.st === 'eval') return z.side === 'S' ? h >= z.y1 + s.AWAY * z.atr : l <= z.y0 - s.AWAY * z.atr
    return false
  })
}

/** pilot `expireTo(t)` :359 */
function sureDolumu(s: Pick<KabulRetSabitDegerleri, 'EXPIRE'>, bolgeler: KabulRetBolgesi[], t: number): void {
  for (const z of bolgeler) {
    if (z.st === 'wait' && t - z.lockT > s.EXPIRE) {
      z.st = 'expired'
      z.resT = z.lockT + s.EXPIRE
    }
  }
}

/**
 * d1 E2: `t` anındaki girdiden ÖNCE kapanmış saat (pilot `while(h1[hi].T<c.t) onClose(...)` :382). Kapanış = o saatin son
 * girdisinin fiyatı (`sonFiyat`). Aynı saat bir kez; `sonFiyat` yoksa (mum boşluğundan sonra) kapanış yok.
 */
function bekleyenKapanis(s: Pick<KabulRetSabitDegerleri, 'IVMS' | 'K'>, d: KabulRetTurDurumu, t: number): void {
  if (d.sonFiyat === null || d.sonFiyatMs === null) return
  const saat = Math.floor(d.sonFiyatMs / s.IVMS) * s.IVMS
  if (saat + s.IVMS > t || (d.kapanisSaati !== null && saat <= d.kapanisSaati)) return
  kapanisOlayi(s, d.bolgeler, { t: saat, c: d.sonFiyat, T: saat + s.IVMS - 1 })
  d.kapanisSaati = saat
}

/**
 * Dakikanın başında bir kez: önce bekleyen saat kapanışı, sonra süre dolumu (pilot `catchUp` sırası :382-383). Motor bunu her
 * girdinin başında çağırır; dışa açık hâli vektör testinin pilot `expireTo(end)` kapanışı içindir (aynı adım, sıradaki dakika).
 */
export function kabulRetDakikaBasi(s: KabulRetSabitDegerleri, d: KabulRetTurDurumu, g: number): void {
  dakikaBasi(s, d, g)
}
function dakikaBasi(s: KabulRetSabitDegerleri, d: KabulRetTurDurumu, g: number): void {
  if (d.dakikaMs !== null && g <= d.dakikaMs) return
  bekleyenKapanis(s, d, g)
  sureDolumu(s, d.bolgeler, g)
  d.dakikaMs = g
}

/** Girdinin fiyatı kaydedilir; saatin son anıysa kapanış hemen uygulanır (sonraki girdiyi beklemez — sonuç aynı). */
function fiyatKaydi(s: KabulRetSabitDegerleri, d: KabulRetTurDurumu, p: number, tm: number): void {
  d.sonFiyat = p
  d.sonFiyatMs = tm
  if ((tm + 1) % s.IVMS === 0) bekleyenKapanis(s, d, tm + 1)
}

/** Sonuçlanan bölgenin doğru okuması (bir kez; sonuç değişmez). */
function dogrulariYaz(d: KabulRetTurDurumu): void {
  for (const z of d.bolgeler) if (z.dogru === null) z.dogru = kabulRetDogruMu(z)
}

function durumKopyasi(d: KabulRetTurDurumu): KabulRetTurDurumu {
  return { ...d, bolgeler: d.bolgeler.map((z) => ({ ...z, ol: { ...z.ol } })), kilitAtr: d.kilitAtr ? { ...d.kilitAtr } : null }
}

/**
 * Motorun `islemKaydiGerekir` sorusu (kopya üzerinde): dakikanın başındaki saat kapanışı ve süre dolumu uygulanmış hâlde
 * pilot `needs` boş değil mi. Kayıt dakikasında da mum dakikasında da aynı sıra (motor soruyu mumdan önce sorar).
 */
export function kabulRetIslemKaydiGerekir(sabitler: DersSabitleri, durum: KabulRetTurDurumu, mum: Mum): boolean {
  const s = kabulRetSabitleri(sabitler)
  if (mum.closeTime !== mum.openTime + DAKIKA_MS - 1) return false
  const d = durumKopyasi(durum)
  dakikaBasi(s, d, mum.openTime)
  return kabulRetIhtiyaci(s, d.bolgeler, mum.openTime, mum.high, mum.low).length > 0
}

const ornekMi = (m: Mum) => m.openTime === m.closeTime && typeof (m as { ornek?: unknown }).ornek === 'string'

/**
 * Bir girdiyi yürüt: 1m mum (uzanmayan dakika: `best` mum uçlarından, d1 K2) ya da işlem örneği (pilot `onPrice`). Uzanan bir
 * 1m mum mum olarak GELMEZ (motor önce `islemKaydiGerekir` sorar) — gelirse kalıp kusuru (RangeError), sıra uydurulmaz.
 */
export function kabulRetGirdisi(s: KabulRetSabitDegerleri, d: KabulRetTurDurumu, m: Mum): void {
  if (ornekMi(m)) {
    dakikaBasi(s, d, Math.floor(m.openTime / DAKIKA_MS) * DAKIKA_MS)
    fiyatOlayi(s, d.bolgeler, m.close, m.openTime)
    fiyatKaydi(s, d, m.close, m.openTime)
  } else {
    if (m.closeTime !== m.openTime + DAKIKA_MS - 1) throw new RangeError(`kabul-ret: 1m mum değil (${m.openTime})`)
    dakikaBasi(s, d, m.openTime)
    if (kabulRetIhtiyaci(s, d.bolgeler, m.openTime, m.high, m.low).length) throw new RangeError(`kabul-ret: işlem kaydı gereken dakika mum olarak geldi (${m.openTime})`)
    for (const z of d.bolgeler) {
      if (z.st !== 'eval' || m.openTime < z.touchT!) continue
      const mv = z.side === 'S' ? m.high - z.y1 : z.y0 - m.low
      if (mv > z.best!) z.best = mv
    }
    fiyatKaydi(s, d, m.close, m.closeTime)
  }
  dogrulariYaz(d)
}

/**
 * d1 E1 · KARAR 140: `g` dakikası VOID — işlem kaydı eksiğinde (`eksikMum` var) yalnız o dakikaya uzanan açık bölgeler
 * (pilot :386-387 `rel`), mum boşluğunda (`eksikMum` yok) açık bölgelerin hepsi (pilot :376 `e.need = act`). Önce dakika başı
 * (saat kapanışı + süre dolumu). `resT` = dakikanın sonu. İşlem kaydı eksiğinde dakikanın kapanışı `eksikMum.c` (gerçek 1m
 * kapanışı) saat kapanışına girer; mum boşluğunda `sonFiyat` bilinmez (null).
 */
export function kabulRetKismiVoid(s: KabulRetSabitDegerleri, d: KabulRetTurDurumu, g: number, neden: string, eksikMum: { o: number; h: number; l: number; c: number } | null): void {
  dakikaBasi(s, d, g)
  const hedef = eksikMum ? kabulRetIhtiyaci(s, d.bolgeler, g, eksikMum.h, eksikMum.l) : d.bolgeler.filter((z) => aktifMi(z) && g + DAKIKA_MS - 1 > z.lockT)
  for (const z of hedef) {
    if (!aktifMi(z)) continue
    z.st = 'void'
    z.resT = g + DAKIKA_MS - 1
    z.voidNeden = neden
    z.voidMs = g
  }
  if (eksikMum) fiyatKaydi(s, d, eksikMum.c, g + DAKIKA_MS - 1)
  else {
    d.sonFiyat = null
    d.sonFiyatMs = null
  }
}

// ─── Karneler (pilot renderF4 / renderF5 / sentence; metin istemcide) ─────────

const oran = (a: readonly KabulRetBolgesi[], ok: (z: KabulRetBolgesi) => boolean) => ({ a: a.filter(ok).length, b: a.length })
const ortalama = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null)

export interface KabulRetTurKarnesiHam {
  okunan: number
  ulasti: number
  dogru: { a: number; b: number }
  retDondu: { a: number; b: number }
  kabulDonmedi: { a: number; b: number }
  kilitAtrOrt: number | null
  void: { n: number }
  kapandi: boolean
}

/** pilot `renderF4` :654-680 (tur = 3 bölge). */
export function kabulRetTurKarnesi(bolgeler: readonly KabulRetBolgesi[]): KabulRetTurKarnesiHam {
  const t = bolgeler.filter(sinandiMi)
  const rj = t.filter((z) => z.okuma === 'RET'), ac = t.filter((z) => z.okuma === 'KABUL')
  const dogru = (z: KabulRetBolgesi) => kabulRetDogruMu(z) === true
  return {
    okunan: bolgeler.length,
    ulasti: t.length,
    dogru: oran(t, dogru),
    retDondu: oran(rj, dogru),
    kabulDonmedi: oran(ac, dogru),
    kilitAtrOrt: ortalama(bolgeler.filter((z) => z.atr > 0).map((z) => z.atr)),
    void: { n: bolgeler.filter((z) => z.st === 'void').length },
    kapandi: bolgeler.length === TUR_BOYU && !bolgeler.some(aktifMi),
  }
}

export interface KabulRetDersKarnesiHam {
  okunan: number
  puanlanan: number
  dogruSayisi: number
  dogru: { ok: number; n: number } | null
  ortFitil: number | null
  ortZiyaret: number | null
  hicUlasilmadi: number
  kilitAtrOrt: number | null
}

/** pilot `renderF5` :697-720 + «TÜM TURLAR» :678 — bütün seferlerin bölgeleri; değerler ancak ≥ 3 puanlanmışta. */
export function kabulRetDersKarnesi(zs: readonly KabulRetBolgesi[]): KabulRetDersKarnesiHam {
  const t = zs.filter(sinandiMi)
  const ok = t.filter((z) => kabulRetDogruMu(z) === true).length
  const hazir = t.length >= KABUL_RET_KARNE_ESIGI
  const wk = t.map((z) => z.ol.fitil).filter((x): x is number => x !== null)
  return {
    okunan: zs.length,
    puanlanan: t.length,
    dogruSayisi: ok,
    dogru: hazir ? { ok, n: t.length } : null,
    ortFitil: hazir ? ortalama(wk) : null,
    ortZiyaret: hazir ? ortalama(t.map((z) => z.ol.ziyaret)) : null,
    hicUlasilmadi: zs.filter((z) => z.st === 'expired').length,
    kilitAtrOrt: hazir ? ortalama(t.map((z) => z.atr)) : null,
  }
}

/** pilot `sentence(zs)` :683-696 girdisi: ilk cümle her zaman, ikinci cümle fitil grubu ya da (yoksa) ziyaret grubu. */
export interface KabulRetCumleGirdisi {
  ok: number
  n: number
  retDondu: { a: number; b: number }
  kabulDonmedi: { a: number; b: number }
  fitil: { esik: number; a: number; b: number; c: number; d: number } | null
  ziyaret: { many: number; a: number; b: number; c: number; d: number } | null
}

export function kabulRetCumleGirdisi(s: Pick<KabulRetSabitDegerleri, 'WICKY' | 'MANY'>, zs: readonly KabulRetBolgesi[]): KabulRetCumleGirdisi {
  const t = zs.filter(sinandiMi)
  const ok = t.filter((z) => kabulRetDogruMu(z) === true).length
  const rj = t.filter((z) => z.okuma === 'RET'), ac = t.filter((z) => z.okuma === 'KABUL')
  const turn = (a: readonly KabulRetBolgesi[]) => a.filter((z) => z.st === 'held').length
  const W = t.filter((z) => z.ol.fitil !== null && z.ol.fitil >= s.WICKY), B = t.filter((z) => z.ol.fitil !== null && z.ol.fitil < s.WICKY)
  const one = t.filter((z) => z.ol.ziyaret === 1), many = t.filter((z) => z.ol.ziyaret >= s.MANY)
  const fitil = W.length && B.length ? { esik: Math.round(s.WICKY * 100), a: turn(W), b: W.length, c: turn(B), d: B.length } : null
  const ziyaret = !fitil && one.length && many.length ? { many: s.MANY, a: turn(one), b: one.length, c: turn(many), d: many.length } : null
  return { ok, n: t.length, retDondu: { a: turn(rj), b: rj.length }, kabulDonmedi: { a: ac.length - turn(ac), b: ac.length }, fitil, ziyaret }
}

// ─── Kilit ───────────────────────────────────────────────────────────────────

function kararHatasi(mesaj: string, ayrinti?: Record<string, unknown>): TrainHatasi {
  return new TrainHatasi('INVALID_DECISION', mesaj, ayrinti)
}

/** Tur 3 bölgeyle dolu → 400 `INVALID_DECISION {neden: 'TUR_DOLU'}` (`p17.ret.TUR_DOLU`). */
export function kabulRetTurDoluHatasi(): TrainHatasi {
  return kararHatasi('Round is full', { neden: 'TUR_DOLU' })
}

/** Taslak ölçümü (önizleme ve kilit aynı yol): kıstırılmış aralık + pilot `judge` ret sırası (+ ZIYARET_YOK). */
export interface KabulRetTaslagi {
  sekil: BolgeSekli
  side: BolgeTarafi
  gap: number
  wAtr: number
  dAtr: number
  h: KabulHist
  h4: KabulHist
  neden: 'MAXZ' | 'FIYATI_KAPSIYOR' | 'FIYATA_YAKIN' | 'ZIYARET_YOK' | null
}

/** pilot `shape` + `judge` :456-471 — `aktif` = seferdeki açık bölge, mumlar kapanmış son NK 1h / NK4 4h. */
export function kabulRetTaslagi(
  s: KabulRetSabitDegerleri, atr: number, fiyatAn: number, cizim: { a: number; b: number; dokunus: boolean }, aktif: number,
  mumlar1h: readonly Mum[], mumlar4h: readonly Mum[],
): KabulRetTaslagi {
  const sekil = bolgeSekli(s, atr, cizim.a, cizim.b, cizim.dokunus)
  const j = bolgeYargisi(s, atr, fiyatAn, sekil, aktif, 0)
  const h = kabulHist(sekil.y0, sekil.y1, mumlar1h)
  const h4 = kabulHist(sekil.y0, sekil.y1, mumlar4h)
  const neden = j.neden ?? (h.n ? null : 'ZIYARET_YOK')
  return { sekil, side: j.side, gap: j.gap, wAtr: j.wAtr, dAtr: j.dAtr, h, h4, neden }
}

/** Son NK kapanmış 1h ve NK4 4h (sırasıyla ardışık, doğru aralık); kısa ya da delikliyse 409 (uydurma ölçü yok). */
export function kabulRetSerileri(s: KabulRetSabitDegerleri, mumlar1h: readonly Mum[], mumlar4h: readonly Mum[]): { m1: Mum[]; m4: Mum[]; atr: number } {
  const m1 = mumlar1h.slice(-s.NK)
  const m4 = mumlar4h.slice(-s.NK4)
  if (m1.length <= CIZIM_MUM_ESIGI) throw new TrainHatasi('MARKET_OFFLINE', 'Not enough closed candles', { neden: 'MUM_EKSIK', mum: m1.length })
  let atr: number | null
  try {
    for (const [dizi, ms] of [[m1, s.IVMS], [m4, s.IVMS4]] as const) {
      for (let i = 0; i < dizi.length; i++) {
        const m = dizi[i]!
        if (m.closeTime !== m.openTime + ms - 1 || (i > 0 && m.openTime !== dizi[i - 1]!.closeTime + 1)) throw new RangeError('aralık')
      }
    }
    atr = wilderAtr(m1, s.ATRN)
  } catch (e) {
    if (e instanceof RangeError) throw new TrainHatasi('MARKET_OFFLINE', 'Candle history is incomplete', { neden: 'MUM_EKSIK' })
    throw e
  }
  if (!m4.length) throw new TrainHatasi('MARKET_OFFLINE', 'Closed candles are unavailable', { neden: 'MUM_EKSIK', aralik: s.IV4 })
  if (atr === null || !(atr > 0)) throw new TrainHatasi('MARKET_OFFLINE', 'ATR is unavailable', { neden: 'ATR_YOK' })
  return { m1, m4, atr }
}

/** Seriler tazelik: son kapanmış 1h / 4h, canlı anın bulunduğu mumdan hemen önceki olmalı (P04 `atrTazeMi` eşi). */
export function kabulRetTazeMi(s: Pick<KabulRetSabitDegerleri, 'IVMS' | 'IVMS4'>, atrMumMs: number, mum4Ms: number, zamanMs: number): boolean {
  return atrMumMs + s.IVMS === Math.floor(zamanMs / s.IVMS) * s.IVMS && mum4Ms + s.IVMS4 === Math.floor(zamanMs / s.IVMS4) * s.IVMS4
}

/** Bölgeyi kur (pilot `lockDraft` :474-480). Reddi `INVALID_DECISION` (neden kodlu) ya da `MARKET_OFFLINE`. */
function bolgeKilitle(s: KabulRetSabitDegerleri, k: KabulRetKarari, canli: CanliFiyat | null, kilitMs: number): KabulRetBolgesi {
  if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is unavailable')
  if (!kabulRetTazeMi(s, k.baglam.atrMumMs, k.baglam.mum4Ms, canli.zamanMs)) {
    throw new TrainHatasi('MARKET_OFFLINE', 'Candle history is stale', { neden: 'MUM_EKSIK', atrMumMs: k.baglam.atrMumMs, mum4Ms: k.baglam.mum4Ms })
  }
  const sekil = bolgeSekli(s, k.baglam.atr, k.cizim.a, k.cizim.b, k.cizim.dokunus)
  const j = bolgeYargisi(s, k.baglam.atr, canli.fiyat, sekil, k.baglam.aktif, 0)
  if (!j.ok) throw kararHatasi('Zone rejected', { neden: j.neden, gap: j.gap, wAtr: j.wAtr, dAtr: j.dAtr })
  if (!k.baglam.ol.inK) throw kararHatasi('Zone rejected', { neden: 'ZIYARET_YOK', gap: j.gap, wAtr: j.wAtr, dAtr: j.dAtr })
  const n = k.baglam.n
  return {
    id: k.id, n, round: siraninTuru(n, TUR_BOYU), y0: sekil.y0, y1: sekil.y1, side: j.side, atr: k.baglam.atr, lockT: kilitMs, lockP: canli.fiyat,
    wAtr: j.wAtr, dAtr: j.dAtr, st: 'wait', okuma: k.okuma, ol: { ...k.baglam.ol }, dogru: null,
  }
}

/**
 * İlk mum kapısı (imleç null): motor turun ilk mumunu açılış anının dakikasından verir (`ilkMumMs`); kilit anı (canlı fiyatın
 * zamanı) bir önceki dakikanın sonuna düşebilir. Kilit dakikası ya da hemen sonraki dakika kabul; sonraki dakikaysa o dakikanın
 * başından önce kilitlenen bölgenin `lockT`si dakika başına (−1 ms) kayar — işlenmemiş saniyeler sessizce «kilitten sonra»
 * sayılmaz (P04 `kararVer` işlenmiş ufuk kuralı). Daha ilerisi süreksizlik (false).
 */
function ilkMumKapisi(d: KabulRetTurDurumu, g: number): boolean {
  const kilitDk = Math.floor(Math.min(...d.bolgeler.map((z) => z.lockT)) / DAKIKA_MS) * DAKIKA_MS
  if (g > kilitDk + DAKIKA_MS) return false
  for (const z of d.bolgeler) if (z.lockT < g - 1) z.lockT = g - 1
  return true
}

function adimSonu(tur: { durum: KalipAdimi<KabulRetTurDurumu>['durum'] }, d: KabulRetTurDurumu): KalipAdimi<KabulRetTurDurumu> {
  const karne = kabulRetTurKarnesi(d.bolgeler)
  if (!karne.kapandi) return { durum: tur.durum, dolumlar: [], durumVerisi: d }
  const sonuc = { ...karne, bolgeKayitlari: d.bolgeler }
  // KARAR 140: üç bölge de VOID → tur VOID; değilse KAPANDI (kalanlarla puanlanır, net 0).
  // VOID turda `void` = sebep (motorun VOID sözleşmesi); karnenin VOID sayısı `bolgeKayitlari`ndan yeniden sayılır.
  if (d.bolgeler.every((z) => z.st === 'void')) return { durum: 'VOID', dolumlar: [], durumVerisi: d, sonuc: { ...sonuc, void: d.bolgeler[0]!.voidNeden ?? 'VERI_YOK' } }
  return { durum: 'KAPANDI', dolumlar: [], durumVerisi: d, netP1x: 0, sonuc }
}

// ─── Kalıp ───────────────────────────────────────────────────────────────────

export const kabulRetKalibi: TrainKalibi<KabulRetKarari, KabulRetTurDurumu> = {
  id: 'kabul-ret',
  canliFiyatGerekir: true,

  /** Ham kararı doğrula; ATR (Wilder, NK 1h) ve kilit ölçülerini (1h NK + 4h NK4) SUNUCU mumlarından kur. */
  dogrula(sabitler, karar) {
    const s = kabulRetSabitleri(sabitler)
    const r = KabulRetHamKarariSemasi.safeParse(karar)
    if (!r.success) throw kararHatasi('Invalid zone decision', { sorunlar: r.error.issues.map((i) => i.path.join('.')) })
    const { m1, m4, atr } = kabulRetSerileri(s, r.data.baglam.mumlar1h, r.data.baglam.mumlar4h)
    const sekil = bolgeSekli(s, atr, r.data.cizim.a, r.data.cizim.b, r.data.cizim.dokunus)
    const h = kabulHist(sekil.y0, sekil.y1, m1)
    const h4 = kabulHist(sekil.y0, sekil.y1, m4)
    return {
      id: r.data.id,
      cizim: r.data.cizim,
      okuma: r.data.okuma,
      baglam: {
        atr, atrMumMs: m1[m1.length - 1]!.openTime, mum4Ms: m4[m4.length - 1]!.openTime, aktif: r.data.baglam.aktif, n: r.data.baglam.n,
        ol: { fitil: h.wick, govde1: h.closes, govde4: h4.closes, ziyaret: h.visits, inK: h.n },
      },
    }
  },

  ac(sabitler, karar, canli): KalipAcilisi<KabulRetTurDurumu> {
    const s = kabulRetSabitleri(sabitler)
    const z = bolgeKilitle(s, karar, canli, canli?.zamanMs ?? 0)
    return {
      durum: 'ACIK', sembol: s.SYM, aralik: '1m', dolumlar: [],
      durumVerisi: { bolgeler: [z], sonFiyat: null, sonFiyatMs: null, kapanisSaati: null, dakikaMs: null, kilitAtr: { deger: karar.baglam.atr, saatMs: karar.baglam.atrMumMs } },
    }
  },

  /** Açık tura bölge ekle (turun 2. ve 3. bölgesi; istemci aynı `POST /sefer/:id/tur`, d2). Aynı id ikinci kez gelirse no-op. */
  kararVer(sabitler, tur, karar, canli): KalipAdimi<KabulRetTurDurumu> {
    const s = kabulRetSabitleri(sabitler)
    const k = kabulRetKalibi.dogrula(sabitler, karar)
    const onceki = tur.durumVerisi
    if (onceki.bolgeler.some((z) => z.id === k.id)) return { durum: tur.durum, dolumlar: [], durumVerisi: onceki }
    if (onceki.bolgeler.length >= TUR_BOYU) throw kabulRetTurDoluHatasi()
    // X58 (X57 emsali): bağlam kilit dışında kuruldu; eskimişse motor tazeden kurar (`AnlikDegistiHatasi` → yeniden deneme, 500 yok).
    if (k.baglam.aktif < onceki.bolgeler.filter(aktifMi).length) throw new AnlikDegistiHatasi('kabul-ret: sefer açık bölge sayısı turunkinden az')
    if (onceki.bolgeler.some((z) => z.n >= k.baglam.n)) throw new AnlikDegistiHatasi('kabul-ret: sıra numarası alınmış')
    // İşlenmiş ufuk (P04 emsali): turun son işlenen 1m mumu kilit anını geçtiyse kilit oraya kayar.
    const ufuk = tur.sonIslenenMumMs === null ? -Infinity : tur.sonIslenenMumMs + DAKIKA_MS - 1
    const z = bolgeKilitle(s, k, canli, Math.max(canli?.zamanMs ?? 0, ufuk))
    const d = durumKopyasi(onceki)
    d.bolgeler.push(z)
    d.kilitAtr = { deger: k.baglam.atr, saatMs: k.baglam.atrMumMs }
    return { durum: 'ACIK', dolumlar: [], durumVerisi: d }
  },

  /** Kapanmış 1m mum ya da işlem örneği (motor sırasıyla, tek tek); tur 3 bölgesi de sonuçlanınca KAPANDI (net 0, dolum yok). */
  ilerlet(sabitler, tur: TurGorunumu<KabulRetKarari, KabulRetTurDurumu>, mumlar): KalipAdimi<KabulRetTurDurumu> {
    const s = kabulRetSabitleri(sabitler)
    const ilk = mumlar[0]
    const d = durumKopyasi(tur.durumVerisi)
    if (ilk && !ornekMi(ilk)) {
      if (tur.sonIslenenMumMs !== null) {
        if (ilk.openTime !== tur.sonIslenenMumMs + DAKIKA_MS) throw new RangeError('kabul-ret: 1m mum boşluğu')
      } else if (!ilkMumKapisi(d, ilk.openTime)) throw new RangeError('kabul-ret: kilit dakikasının mumu yok')
    }
    for (const m of mumlar) kabulRetGirdisi(s, d, m)
    return adimSonu(tur, d)
  },

  /** 4a: bölgesi var, açık (`wait`/`eval`) bölgesi yok → uyur. */
  uykuda: (_s, d) => d.bolgeler.length > 0 && !d.bolgeler.some(aktifMi),

  /**
   * d1 E1 · KARAR 140: `eksikMumMs` dakikası alınamadı. İşlem kaydı eksiğinde (`ayrinti.eksikMum`) yalnız o dakikaya uzanan
   * bölge VOID, öteki bölgeler sürer; mum boşluğunda açık bölgelerin hepsi VOID. İmleç dakikayı geçer. Dakika turun sıradaki
   * mumu değilse null (motor bütün turu VOID eder — önceki yol).
   */
  kismiVoid(sabitler, tur, neden, ayrinti): KismiVoid<KabulRetTurDurumu> | null {
    const g = ayrinti.eksikMumMs
    if (typeof g !== 'number' || !Number.isSafeInteger(g) || g % DAKIKA_MS !== 0) return null
    const d = durumKopyasi(tur.durumVerisi)
    if (tur.sonIslenenMumMs !== null) {
      if (g !== tur.sonIslenenMumMs + DAKIKA_MS) return null
    } else if (!ilkMumKapisi(d, g)) return null
    const e = ayrinti.eksikMum as { o?: unknown; h?: unknown; l?: unknown; c?: unknown } | undefined
    const eksikMum = e && [e.o, e.h, e.l, e.c].every((v) => typeof v === 'number' && Number.isFinite(v))
      ? { o: e.o as number, h: e.h as number, l: e.l as number, c: e.c as number }
      : null
    if (e !== undefined && !eksikMum) return null
    const s = kabulRetSabitleri(sabitler)
    kabulRetKismiVoid(s, d, g, neden, eksikMum)
    dogrulariYaz(d)
    const adim = adimSonu(tur, d)
    if (adim.durum === 'VOID') adim.sonuc = { ...adim.sonuc, ...ayrinti, void: neden }
    return { adim, sonIslenenMumMs: g }
  },
}

// ─── Süre tavanı (P04 emsali, §4 S9) ──────────────────────────────────────────

/** 4c eşi: açık bölge varken ya da bölge yokken null; sayaç son KİLİT anından (`lockT`). */
export function kabulRetSureDurumu(t: SureSabitDegerleri, bolgeler: readonly KabulRetBolgesi[], simdiMs: number): YarimTurSuresi | null {
  return yarimTurSuresi(t, bolgeler.map((z) => ({ lockT: z.lockT, aktif: aktifMi(z) })), simdiMs)
}

export type { BolgeDurumu as KabulRetDurumu }
