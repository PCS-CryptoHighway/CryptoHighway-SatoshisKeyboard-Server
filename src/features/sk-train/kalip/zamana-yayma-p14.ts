/**
 * P14 «Valuation pace / Değerleme hızı» — `zamana-yayma` kalıbının `p14` kipi (P14-PLAN §3 · §6 K3: ayrı dosya,
 * P06 gövdeleri bayt bayt aynı; kip dağıtımı `zamana-yayma.ts` giriş noktalarında ve `kalip.kayit.ts` › `zamanaYaymaEki`te).
 *
 * Pilot `icerik/pilotlar/P14-Y032-degerleme-hizi.html` ile birebir (satır atıfları pilot):
 * - Değerleme puanı `riskOf` (:379-384): DOLUM ANINDAN önce kapanmış günlük kapanışlar (`c.T < t`, T = 1d closeTime),
 *   en az `GOSTERGE_PENCERE[0]`, en çok son `[1]`; z = (ln p − ort ln) ÷ σ (popülasyon), puan = Φ(z) × 100 (`normCdf` :377).
 *   σ = 0 ya da az gün → gösterge yok (`nogauge`). Geleceğe bakış 0.
 * - Pay eğrisi `curveRate` (:386-392): puan > ALIM_BOLGESI → 0; doğrusal ara değer; YETİŞ × YETIS_KAT, tavan %100.
 * - `dolum` (:405-419): DÜZ nakit ÷ adım, son adım kalanın tamamı; HIZLI kalan nakit × pay; < MIN_DOLUM → alım yok `dry`.
 *   Not sırası nogauge → nobuy → dry. Ücret dolum tutarının üstüne, nakitten (KARAR 3). Alımsız adım ücretsiz.
 * - `ozetle` (:425-434): değer = coin × p + kalan nakit; net = (değer − nakit) − ücret.
 *
 * Ürün kuralları (pilottan farklı, gerekçeli):
 * - Dolum fiyatı kalıbın kuralı: adım saatinden sonraki ilk gerçek fiyat örneği (canlı 1s; kopuşta aggTrade — KARAR 42 a/b,
 *   P06 ile aynı). Pilotun «o dakikanın 1m mum kapanışı» kaydı ürüne girmez (§2.1).
 * - Günlük geçmiş (orkestra KARAR A, 2026-11-06): tur açılırken kapanmış 1d × en çok `GOSTERGE_PENCERE[1]` kapanış
 *   (`istemciTurAc` bağlamının `kapanmisMumlar`) `durumVerisi.gunler`e; sefer sürerken kapanan günün kapanışı 1m yolundan
 *   (günün son 1m mumunun kapanışı = Binance 1d kapanışı). O dakikanın mumu alınamadıysa o gün eksik: sayılmaz, uydurulmaz.
 * - Adım VOID (§6 S3 = KARAR 140 `kismiVoid`): adımın kaydı tavanda alınamazsa yalnız o adım VOID (iki planda alım yok);
 *   bitiş kaydı alınamazsa tur VOID (E2, motorun yolu). Yol mumu alınamazsa o dakika atlanır (imleç geçer).
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import {
  TrainHatasi,
  dolumUcretiP1x,
  sayiSabiti,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAcilisi,
  type KalipAdimi,
  type KalipDolumu,
  type KismiVoid,
  type TurGorunumu,
} from '../kalip.arayuz'
import { P14OnizlemeDtoSemasi, P14OnizlemeSorgusuSemasi, P14_BASLANGICLARI, P14_GOSTERGE_BOLGELERI, type P14GostergeBolgesi } from '../train.schema'

export const P14_KIP = 'p14' as const
/** Tur beslemesi 1m (P06 `YURUTME_ARALIGI` ile aynı; mumlar yalnız yol + gün kapanışı). */
export const P14_YURUTME_ARALIGI = '1m'
const DAKIKA_MS = 60e3
const GUN_MS = 864e5
/** Adım aralıkları (ms). Ders `ARALIKLAR` bunların alt kümesi olmalı. */
export const P14_ARALIK_MS: Readonly<Record<string, number>> = { '1m': 60e3, '1h': 36e5, '1d': GUN_MS }
export const P14_PLANLAR = ['flat', 'paced'] as const
export type P14PlanId = (typeof P14_PLANLAR)[number]
export const P14_NOTLARI = ['nogauge', 'nobuy', 'dry', 'void'] as const
export type P14Notu = (typeof P14_NOTLARI)[number]

/**
 * X35 (KARAR 61: istemci türetmez) — defter satırının «kayıt» etiketi: dolum borsa kaydından mı. Üretimde kayıt örneği
 * `tp-sl-tur.ts › aggTradeOrnegi` → `gecmis-aggTrades:<a>`; P06 biçimi `aggTrade:<id>` (`mum.service.ts › kaynakBicimi` onu
 * birincisine indirir; bu saf dosya axios'lu servisi çekmesin diye iki önek burada). Canlı yol `canli-1s`, VOID `void`.
 * Tek kural: karnenin `kayittanAdim` sayacı ve görünür durumun satır bayrağı bunu çağırır (X35-d1).
 */
export const p14KayittanMi = (kaynak: string): boolean => kaynak.startsWith('gecmis-aggTrades:') || kaynak.startsWith('aggTrade:')
/**
 * X35 — OFFLINE adım satırı gecikmesi (pilot :474/:591 `dueAt + 60e3`): adımın kaydı (1m mum) vadeden bir dakika sonra kapanır;
 * o ana dek adım canlı fiyat bekler, sonra «ÇEVRİMDIŞI: adım bekler» satırı çıkar.
 */
export const P14_CEVRIMDISI_GECIKMESI_MS = DAKIKA_MS

// ─── SABİTLER ───────────────────────────────────────────────────────────────

function liste(s: DersSabitleri, ad: string): string[] {
  const v = s[ad]
  if (!v || typeof v.deger !== 'string') throw new RangeError(`train: liste sabiti yok: ${ad}`)
  const l = v.deger.split(',').map((x) => x.trim())
  if (l.length === 0 || l.some((x) => x === '')) throw new RangeError(`train: liste sabiti bozuk: ${ad}`)
  return l
}
const tamsayiListe = (s: DersSabitleri, ad: string) =>
  liste(s, ad).map((x) => {
    const n = Number(x)
    if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`train: liste sabiti sayı değil: ${ad}=${x}`)
    return n
  })

export interface P14Sabitleri {
  fee: number
  semboller: string[]
  tutarlar: number[]
  adimlar: number[]
  araliklar: string[]
  baslangiclar: string[]
  berabere: number
  pencere: { min: number; max: number }
  alimBolgesi: number
  egri: Array<[number, number]>
  yetisKat: number
  minDolum: number
}

export function p14Sabitleri(s: DersSabitleri): P14Sabitleri {
  const [min, max] = tamsayiListe(s, 'GOSTERGE_PENCERE')
  if (min === undefined || max === undefined || min > max || liste(s, 'GOSTERGE_PENCERE').length !== 2) throw new RangeError('train: GOSTERGE_PENCERE "min,max" ister')
  const egri = liste(s, 'HIZ_EGRISI').map((x) => {
    const [a, b] = x.split(':').map(Number)
    if (!Number.isFinite(a) || !Number.isFinite(b) || b! < 0 || b! > 100) throw new RangeError(`train: HIZ_EGRISI noktası bozuk: ${x}`)
    return [a!, b!] as [number, number]
  })
  for (let i = 1; i < egri.length; i++) if (!(egri[i]![0] > egri[i - 1]![0])) throw new RangeError('train: HIZ_EGRISI puanları artan olmalı')
  const araliklar = liste(s, 'ARALIKLAR')
  for (const a of araliklar) if (P14_ARALIK_MS[a] === undefined) throw new RangeError(`train: P14 aralığı ${a}`)
  const baslangiclar = liste(s, 'BASLANGICLAR')
  for (const b of baslangiclar) if (!(P14_BASLANGICLARI as readonly string[]).includes(b)) throw new RangeError(`train: P14 başlangıcı ${b}`)
  return {
    fee: sayiSabiti(s, 'FEE'), semboller: liste(s, 'SEMBOLLER'), tutarlar: tamsayiListe(s, 'TUTARLAR'), adimlar: tamsayiListe(s, 'ADIMLAR'),
    araliklar, baslangiclar, berabere: sayiSabiti(s, 'BERABERE'), pencere: { min, max }, alimBolgesi: sayiSabiti(s, 'ALIM_BOLGESI'),
    egri, yetisKat: sayiSabiti(s, 'YETIS_KAT'), minDolum: sayiSabiti(s, 'MIN_DOLUM'),
  }
}

// ─── DEĞERLEME PUANI + PAY (saf; pilot :377-394) ───────────────────────────

/** Pilot `normCdf` (Abramowitz–Stegun 26.2.17; pilotla aynı katsayılar). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp((-z * z) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z > 0 ? 1 - p : p
}

/** Günlük kapanış: [closeTime, close] (1d mumun kapanış anı = günün son ms'i). */
export type GunKapanisi = [number, number]

/**
 * Pilot `riskOf` + `closesAt`: `t` anından ÖNCE kapanmış günler (T < t), son `max` tanesi. Yetersiz gün ya da σ = 0 → null.
 */
export function degerlemePuani(gunler: readonly GunKapanisi[], p: number, t: number, pencere: { min: number; max: number }): { puan: number; z: number; gun: number } | null {
  const kapanmis = gunler.filter(([T]) => T < t).map(([, c]) => c)
  if (kapanmis.length < pencere.min || !(p > 0)) return null
  const a = kapanmis.slice(-pencere.max).map(Math.log), n = a.length
  const mu = a.reduce((s, x) => s + x, 0) / n
  const sd = Math.sqrt(a.reduce((s, x) => s + (x - mu) * (x - mu), 0) / n)
  if (!(sd > 0)) return null
  const z = (Math.log(p) - mu) / sd
  return { puan: normCdf(z) * 100, z, gun: n }
}

/** Pilot `curveRate`: puan → kalan nakdin yüzdesi (adım başına). */
export function hizPayi(puan: number | null, yetis: boolean, k: Pick<P14Sabitleri, 'egri' | 'alimBolgesi' | 'yetisKat'>): number {
  if (puan === null || puan > k.alimBolgesi) return 0
  const c = k.egri
  let r = c[c.length - 1]![1]
  for (let i = 0; i < c.length - 1; i++) {
    const [x0, y0] = c[i]!, [x1, y1] = c[i + 1]!
    if (puan >= x0 && puan <= x1) {
      r = y0 + ((y1 - y0) * (puan - x0)) / (x1 - x0)
      break
    }
  }
  if (puan < c[0]![0]) r = c[0]![1]
  return Math.min(100, r * (yetis ? k.yetisKat : 1))
}

/** Pilot `band`. */
export function gostergeBolgesi(puan: number, alimBolgesi: number): P14GostergeBolgesi {
  return puan <= alimBolgesi ? P14_GOSTERGE_BOLGELERI[0] : puan >= 100 - alimBolgesi ? P14_GOSTERGE_BOLGELERI[2] : P14_GOSTERGE_BOLGELERI[1]
}

// ─── KARAR ──────────────────────────────────────────────────────────────────

/** POST /sefer/:id/tur `karar` (oyuncu): pilot kare 2. SEÇİM zorunlu, varsayılansız (pilot :551). */
export const P14KarariSemasi = z
  .object({
    sembol: z.string().min(1),
    tutar: z.number().int().positive(),
    adim: z.number().int().positive(),
    aralik: z.string().min(1),
    baslangic: z.enum(P14_BASLANGICLARI),
    secim: z.enum(P14_PLANLAR),
  })
  .strict()
export type P14Karari = z.infer<typeof P14KarariSemasi>

/** İç karar: oyuncu kararı + sunucunun ölçtüğü günlük kapanışlar (istemci veremez; `istemciTurAc` kurar). */
export const P14IcKarariSemasi = P14KarariSemasi.extend({
  gunler: z.array(z.tuple([z.number().int().nonnegative(), z.number().finite().positive()])),
}).strict()
export type P14IcKarari = z.infer<typeof P14IcKarariSemasi>

// ─── İÇ DURUM ───────────────────────────────────────────────────────────────

export interface P14Dolumu {
  t: number
  p: number
  usd: number
  q: number
  fee: number
  ucretP1x: number
  kaynak: string
}

export interface P14Adimi {
  k: number
  /** Plan saati T_k. */
  planMs: number
  /** Dolum anı (örnek); VOID adımda null. */
  t: number | null
  p: number | null
  kaynak: string
  puan: number | null
  gun: number | null
  /** Hızlı planın payı (%) — gösterge yoksa 0. */
  pay: number
  aUsd: number
  bUsd: number
  not: P14Notu | null
}

interface P14Plani {
  qty: number
  spent: number
  fee: number
  worst: number
  best: number
  fills: P14Dolumu[]
}

export interface P14Durumu {
  kip: typeof P14_KIP
  sym: string
  amount: number
  n: number
  iv: string
  ivMs: number
  start: 'gentle' | 'catch'
  pick: P14PlanId
  startAt: number
  endAt: number
  fee: number
  /** Sıradaki adım (0…n; n = bitiş bekleniyor). */
  k: number
  adimlar: P14Adimi[]
  A: P14Plani
  B: P14Plani & { dry: number | null }
  low: number
  high: number
  /** Kapanmış günlük kapanışlar (eski→yeni), en çok `GOSTERGE_PENCERE[1]`. */
  gunler: GunKapanisi[]
  /** Yolu bekleyen 1m mum (P06 `bekleyen` kuralı). */
  bekleyen: { openTime: number; closeTime: number; open: number; high: number; low: number; close: number } | null
}

const kopya = (r: P14Durumu): P14Durumu => JSON.parse(JSON.stringify(r)) as P14Durumu
const nakit = (r: P14Durumu, pl: P14Plani) => r.amount - pl.spent
const deger = (r: P14Durumu, pl: P14Plani, p: number) => pl.qty * p + nakit(r, pl)
const ort = (pl: P14Plani) => (pl.qty > 0 ? (pl.spent + pl.fee) / pl.qty : null)

/** Pilot `isaretle`: dip/tepe + iki planın en kötü/en iyi net anı. */
function isaretle(r: P14Durumu, p: number): void {
  r.low = Math.min(r.low, p)
  r.high = Math.max(r.high, p)
  for (const pl of [r.A, r.B]) {
    const net = deger(r, pl, p) - r.amount - pl.fee
    pl.worst = Math.min(pl.worst, net)
    pl.best = Math.max(pl.best, net)
  }
}

function al(r: P14Durumu, pl: P14Plani, usd: number, p: number, t: number, kaynak: string): P14Dolumu {
  const q = usd / p, fee = usd * r.fee
  pl.qty += q
  pl.spent += usd
  pl.fee += fee
  const d: P14Dolumu = { t, p, usd, q, fee, ucretP1x: dolumUcretiP1x(p, q, r.fee), kaynak }
  pl.fills.push(d)
  return d
}

/** Gün kapanışı ekle (yalnız sondan yeni; pencereyi aşanı at). */
function gunEkle(r: P14Durumu, T: number, c: number, max: number): void {
  const son = r.gunler[r.gunler.length - 1]
  if (son && T <= son[0]) return
  r.gunler.push([T, c])
  if (r.gunler.length > max) r.gunler.splice(0, r.gunler.length - max)
}

/** Pilot `dolum` (:405-419): adım k, fiyat p, an t → iki plan; dönen: yeni dolumlar (plan başına). */
function adimDoldur(r: P14Durumu, k14: P14Sabitleri, p: number, t: number, kaynak: string): { flat: P14Dolumu | null; paced: P14Dolumu | null } {
  const k = r.k
  const g = degerlemePuani(r.gunler, p, t, k14.pencere)
  const satir: P14Adimi = { k, planMs: r.startAt + k * r.ivMs, t, p, kaynak, puan: g?.puan ?? null, gun: g?.gun ?? null, pay: 0, aUsd: 0, bUsd: 0, not: null }
  const usdA = k === r.n - 1 ? nakit(r, r.A) : r.amount / r.n
  const flat = usdA > 0 ? al(r, r.A, usdA, p, t, kaynak) : null
  if (flat) satir.aUsd = usdA
  const pay = g ? hizPayi(g.puan, r.start === 'catch', k14) : 0
  satir.pay = pay
  let usdB = (nakit(r, r.B) * pay) / 100
  if (!g) satir.not = 'nogauge'
  else if (pay <= 0) satir.not = 'nobuy'
  else if (usdB < k14.minDolum) {
    usdB = 0
    satir.not = 'dry'
    if (r.B.dry === null) r.B.dry = k
  }
  const paced = usdB > 0 ? al(r, r.B, usdB, p, t, kaynak) : null
  if (paced) satir.bUsd = usdB
  r.adimlar.push(satir)
  r.k = k + 1
  isaretle(r, p)
  return { flat, paced }
}

/** Pilot `voidAdim` (:420): adım VOID — iki planda alım ve ücret yok. */
function adimVoid(r: P14Durumu): void {
  r.adimlar.push({ k: r.k, planMs: r.startAt + r.k * r.ivMs, t: null, p: null, kaynak: 'void', puan: null, gun: null, pay: 0, aUsd: 0, bUsd: 0, not: 'void' })
  r.k += 1
}

/** Pilot `yeniSefer` (:398): boş iki plan, adım 0; gün listesi boş (çağıran doldurur). */
export function p14YeniDurum(karar: P14Karari, s: Pick<P14Sabitleri, 'fee'>, t: number, p: number): P14Durumu {
  const ivMs = P14_ARALIK_MS[karar.aralik]
  if (!ivMs) throw new RangeError(`train: P14 aralığı yok: ${karar.aralik}`)
  const bos = (): P14Plani => ({ qty: 0, spent: 0, fee: 0, worst: 0, best: 0, fills: [] })
  return {
    kip: P14_KIP, sym: karar.sembol, amount: karar.tutar, n: karar.adim, iv: karar.aralik, ivMs, start: karar.baslangic, pick: karar.secim,
    startAt: t, endAt: t + karar.adim * ivMs, fee: s.fee, k: 0, adimlar: [], A: bos(), B: { ...bos(), dry: null }, low: p, high: p,
    gunler: [], bekleyen: null,
  }
}

/** Saf adım fonksiyonları (vektör eşdeğerliği testi pilotun `dolum`/`voidAdim` sırasını bunlarla oynatır). */
export { adimDoldur as p14AdimDoldur, adimVoid as p14AdimVoid }

/** Bir planın o anki satırı (pilot `planTablo`): fiyat verilmezse değer/net null. Ücret defterden (dolum başına cent). */
export function p14PlanAnlik(r: P14Durumu, plan: P14PlanId, p: number | null) {
  const pl = plan === 'flat' ? r.A : r.B
  const d = p === null ? null : deger(r, pl, p)
  return {
    ort: ort(pl), adet: pl.qty, kalanP1x: Math.round(nakit(r, pl) * 100), ucretP1x: pl.fills.reduce((a, f) => a + f.ucretP1x, 0),
    deger: d, net: d === null ? null : d - r.amount - pl.fee, enKotu: pl.worst, enIyi: pl.best, dolumSayisi: pl.fills.length,
  }
}

const siradakiOlay = (r: P14Durumu) => (r.k < r.n ? r.startAt + r.k * r.ivMs : r.endAt)

/** Worker için: açık turun sıradaki olay saati (adım ya da bitiş). */
export function p14SiradakiOlayMs(r: P14Durumu): number {
  return siradakiOlay(r)
}

const dolumu = (d: P14Dolumu): KalipDolumu => ({ zamanMs: d.t, fiyat: d.p, adet: d.q, yon: 'BUY', ucretP1x: d.ucretP1x, kaynak: d.kaynak })
const secilen = (r: P14Durumu, x: { flat: P14Dolumu | null; paced: P14Dolumu | null }) => (r.pick === 'flat' ? x.flat : x.paced)

// ─── SONUÇ ──────────────────────────────────────────────────────────────────

export interface P14PlanSonucu {
  ort: number | null
  adet: number
  kalanNakit: number
  sonDeger: number
  brut: number
  ucret: number
  net: number
  enKotu: number
  enIyi: number
  dolumSayisi: number
  brutP1x: number
  ucretP1x: number
  netP1x: number
  dolumlar: Array<{ zamanMs: number; fiyat: number; usd: number; adet: number; ucretP1x: number; kaynak: string }>
}

export interface P14Sonucu {
  kalip: 'zamana-yayma'
  kip: typeof P14_KIP
  plan: P14Karari
  baslangicMs: number
  planBitisMs: number
  bitisMs: number
  bitisFiyati: number
  bitisKaynagi: string
  dip: number
  tepe: number
  planlar: Record<P14PlanId, P14PlanSonucu>
  /** Hızlı net − düz net; |fark| ≤ berabere eşiği → önde yok (pilot NEREDEYSE BERABERE). */
  fark: number
  berabereEsigi: number
  onde: P14PlanId | null
  secimOnde: boolean | null
  adimSayisi: number
  /** Puanı ALIM_BOLGESI içinde olan adımlar (pilot `cheap`). */
  ucuzAdim: number
  voidAdim: number
  /** Dolumu kayıttan (aggTrade) gelen adımlar (pilot `rec`). */
  kayittanAdim: number
  /** Hızlı planın nakdinin ilk tükendiği adım (pilot `dry`); yoksa null. */
  nakitTukendiAdim: number | null
  adimlar: P14Adimi[]
  netP1x: number
  ucretP1x: number
}

function planSonucu(r: P14Durumu, pl: P14Plani, p: number): P14PlanSonucu {
  const sonDeger = deger(r, pl, p)
  const brutP1x = Math.round(sonDeger * 100) - r.amount * 100
  const ucretP1x = pl.fills.reduce((a, d) => a + d.ucretP1x, 0)
  return {
    ort: ort(pl), adet: pl.qty, kalanNakit: nakit(r, pl), sonDeger, brut: sonDeger - r.amount, ucret: pl.fee, net: sonDeger - r.amount - pl.fee,
    enKotu: pl.worst, enIyi: pl.best, dolumSayisi: pl.fills.length, brutP1x, ucretP1x, netP1x: brutP1x - ucretP1x,
    dolumlar: pl.fills.map((d) => ({ zamanMs: d.t, fiyat: d.p, usd: d.usd, adet: d.q, ucretP1x: d.ucretP1x, kaynak: d.kaynak })),
  }
}

export function p14Sonucla(r: P14Durumu, p: number, t: number, kaynak: string, k14: Pick<P14Sabitleri, 'berabere' | 'alimBolgesi'>): P14Sonucu {
  const flat = planSonucu(r, r.A, p), paced = planSonucu(r, r.B, p)
  const fark = paced.net - flat.net, esik = r.amount * k14.berabere
  const onde: P14PlanId | null = Math.abs(fark) <= esik ? null : fark > 0 ? 'paced' : 'flat'
  const s = r.pick === 'flat' ? flat : paced
  return {
    kalip: 'zamana-yayma', kip: P14_KIP,
    plan: { sembol: r.sym, tutar: r.amount, adim: r.n, aralik: r.iv, baslangic: r.start, secim: r.pick },
    baslangicMs: r.startAt, planBitisMs: r.endAt, bitisMs: t, bitisFiyati: p, bitisKaynagi: kaynak, dip: r.low, tepe: r.high,
    planlar: { flat, paced }, fark, berabereEsigi: esik, onde, secimOnde: onde === null ? null : onde === r.pick,
    adimSayisi: r.n,
    ucuzAdim: r.adimlar.filter((a) => a.puan !== null && a.puan <= k14.alimBolgesi).length,
    voidAdim: r.adimlar.filter((a) => a.not === 'void').length,
    kayittanAdim: r.adimlar.filter((a) => p14KayittanMi(a.kaynak)).length,
    nakitTukendiAdim: r.B.dry,
    adimlar: r.adimlar,
    netP1x: s.netP1x, ucretP1x: s.ucretP1x,
  }
}

// ─── KALIP (P14 kipi) ───────────────────────────────────────────────────────

/** P06 `kayitTuru` kuralı (P06 gövdesine dokunmamak için kopya): dakika hizalı 1m mum ya da tek fiyatlı kaynaklı örnek. */
function kayitTuru(m: Mum): 'mum' | 'ornek' {
  for (const v of [m.open, m.high, m.low, m.close]) if (!Number.isFinite(v) || v <= 0) throw new RangeError(`train: bozuk kayıt ${m.openTime}`)
  if (m.closeTime === m.openTime) {
    const k = (m as Mum & { kaynak?: unknown }).kaynak
    if (typeof k !== 'string' || k === '') throw new RangeError(`train: kaynaksız fiyat örneği ${m.openTime}`)
    if (!(m.open === m.high && m.high === m.low && m.low === m.close)) throw new RangeError(`train: fiyat örneği tek fiyat ister ${m.openTime}`)
    return 'ornek'
  }
  if (m.closeTime - m.openTime + 1 !== DAKIKA_MS || m.openTime % DAKIKA_MS !== 0) throw new RangeError(`train: zamana-yayma 1m mum ya da fiyat örneği ister (${m.openTime})`)
  return 'mum'
}

const yolaIsle = (r: P14Durumu, m: { open: number; high: number; low: number; close: number }) => {
  for (const p of [m.open, m.high, m.low, m.close]) isaretle(r, p)
}
/** Günün son 1m mumu mu (kapanışı = günün 1d kapanışı)? */
const gunSonuMu = (m: { closeTime: number }) => (m.closeTime + 1) % GUN_MS === 0

export const p14Kalibi = {
  dogrula(sabitler: DersSabitleri, karar: unknown): P14IcKarari {
    const k = P14IcKarariSemasi.safeParse(karar)
    if (!k.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid plan', { hatalar: k.error.issues.map((i) => i.path.join('.')) })
    const c = k.data, s = p14Sabitleri(sabitler)
    const izin: Array<[keyof P14Karari, boolean]> = [
      ['sembol', s.semboller.includes(c.sembol)],
      ['tutar', s.tutarlar.includes(c.tutar)],
      ['adim', s.adimlar.includes(c.adim)],
      ['aralik', s.araliklar.includes(c.aralik)],
      ['baslangic', s.baslangiclar.includes(c.baslangic)],
    ]
    const disari = izin.filter(([, ok]) => !ok).map(([ad]) => ad)
    if (disari.length) throw new TrainHatasi('INVALID_DECISION', 'Plan option is not offered', { hatalar: disari })
    return c
  },

  ac(sabitler: DersSabitleri, karar: P14IcKarari, canli: CanliFiyat | null): KalipAcilisi<P14Durumu> {
    if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'No live price')
    if (canli.sembol !== karar.sembol) throw new RangeError(`train: canlı fiyat ${canli.sembol}, plan ${karar.sembol}`)
    const s = p14Sabitleri(sabitler), t = canli.zamanMs, p = canli.fiyat
    const r = p14YeniDurum(karar, s, t, p)
    for (const [T, c] of [...karar.gunler].sort((a, b) => a[0] - b[0])) if (T < t) gunEkle(r, T, c, s.pencere.max)
    // Pilot :550 · ara hâl 2: gösterge yoksa BAŞLAT kilitli (açılış anında kapanmış gün az ya da σ = 0) → 409, tur açılmaz.
    if (!degerlemePuani(r.gunler, p, t, s.pencere)) throw new TrainHatasi('MARKET_OFFLINE', 'No valuation gauge yet', { neden: 'GOSTERGE_YOK', gun: r.gunler.length })
    const ilk = adimDoldur(r, s, p, t, 'canli-1s')
    const d = secilen(r, ilk)
    return { durum: 'ACIK', sembol: karar.sembol, aralik: P14_YURUTME_ARALIGI, dolumlar: d ? [dolumu(d)] : [], durumVerisi: r }
  },

  ilerlet(sabitler: DersSabitleri, tur: TurGorunumu<unknown, P14Durumu>, kayitlar: readonly Mum[]): KalipAdimi<P14Durumu> {
    const s = p14Sabitleri(sabitler)
    const r = kopya(tur.durumVerisi)
    const yeni: KalipDolumu[] = []
    const sirali = kayitlar.map((m) => ({ m, tur: kayitTuru(m) })).sort((a, b) => a.m.openTime - b.m.openTime || (a.tur === b.tur ? 0 : a.tur === 'ornek' ? -1 : 1))
    for (const { m, tur: kt } of sirali) {
      if (m.openTime < r.startAt) continue
      if (kt === 'mum') {
        if (gunSonuMu(m)) gunEkle(r, m.closeTime, m.close, s.pencere.max) // KARAR A: günün kapanışı 1m yolundan
        if (r.bekleyen) yolaIsle(r, r.bekleyen)
        r.bekleyen = null
        const { openTime, closeTime, open, high, low, close } = m
        if (siradakiOlay(r) <= closeTime) r.bekleyen = { openTime, closeTime, open, high, low, close }
        else yolaIsle(r, m)
        continue
      }
      if (m.openTime < siradakiOlay(r)) {
        isaretle(r, m.open)
        continue
      }
      if (r.bekleyen && m.openTime > r.bekleyen.closeTime) yolaIsle(r, r.bekleyen)
      r.bekleyen = null
      const kaynak = (m as Mum & { kaynak: string }).kaynak
      while (r.k < r.n && m.openTime >= siradakiOlay(r)) {
        const d = secilen(r, adimDoldur(r, s, m.open, m.openTime, kaynak))
        if (d) yeni.push(dolumu(d))
      }
      if (r.k === r.n && m.openTime >= siradakiOlay(r)) {
        isaretle(r, m.open)
        const sonuc = p14Sonucla(r, m.open, m.openTime, kaynak, s)
        return { durum: 'KAPANDI', durumVerisi: r, netP1x: sonuc.netP1x, sonuc: sonuc as unknown as Record<string, unknown>, dolumlar: yeni }
      }
    }
    return { durum: 'ACIK', durumVerisi: r, dolumlar: yeni }
  },

  kararVer(_sabitler: DersSabitleri, tur: TurGorunumu<unknown, P14Durumu>, karar: unknown, _canli: CanliFiyat | null, simdiMs: number): KalipAdimi<P14Durumu> {
    const k = z.object({ eylem: z.literal('birak') }).strict().safeParse(karar)
    if (!k.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision')
    const r = tur.durumVerisi
    if (simdiMs >= r.endAt) throw new TrainHatasi('WINDOW_CLOSED', 'Plan time is over; the scorecard is coming', { planBitisMs: r.endAt })
    return { durum: 'VOID', dolumlar: [], durumVerisi: r, sonuc: { void: 'BIRAKILDI', birakmaMs: simdiMs, adim: r.k, toplamAdim: r.n } }
  },

  /**
   * KARAR 140 (§6 S3 · E2): motor gerçek kaydı alamadı.
   * - Eksik olan sıradaki ADIMIN örneğiyse (k < n): yalnız o adım VOID (iki planda alım yok), imleç yerinde; tur sürer.
   *   X22 (N4): imleç henüz null ise (1m aralıkta ilk mum işlenmeden ilk adımın kaydı tavana takıldı) de yalnız adım VOID;
   *   imleç null kalır (`KismiVoid.sonIslenenMumMs` null = değişmez), tur VOID olmaz.
   * - Eksik olan bitiş örneğiyse: null → motor turu VOID eder (E2; bitiş VOID olmaz, beklemez de).
   * - Eksik olan sıradaki 1m YOL mumuysa: o dakika atlanır (imleç geçer); günün son dakikasıysa o günün kapanışı eksik kalır
   *   (KARAR A: sayılmaz, uydurulmaz).
   * - Başka her durum: null (bütün tur VOID, P06 ile aynı).
   */
  kismiVoid(_sabitler: DersSabitleri, tur: TurGorunumu<unknown, P14Durumu>, _neden: string, ayrinti: Record<string, unknown>): KismiVoid<P14Durumu> | null {
    const g = ayrinti.eksikMumMs
    if (typeof g !== 'number' || !Number.isSafeInteger(g)) return null
    const r0 = tur.durumVerisi
    if (typeof ayrinti.kaynak === 'string') {
      if (r0.k >= r0.n || g !== siradakiOlay(r0)) return null
      const r = kopya(r0)
      adimVoid(r)
      return { adim: { durum: tur.durum, dolumlar: [], durumVerisi: r }, sonIslenenMumMs: tur.sonIslenenMumMs }
    }
    if (g % DAKIKA_MS !== 0 || tur.sonIslenenMumMs === null || g !== tur.sonIslenenMumMs + DAKIKA_MS) return null
    return { adim: { durum: tur.durum, dolumlar: [], durumVerisi: kopya(r0) }, sonIslenenMumMs: g }
  },
}

// ─── UÇ BAĞLARI (kalıp eki dağıtımı `kalip.kayit.ts` › `zamanaYaymaEki`) ────

const metinSabiti = (s: DersSabitleri, ad: string): string => {
  const v = s[ad]
  if (!v || typeof v.deger !== 'string' || v.deger === '') throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return v.deger
}
const tamsayiSabiti = (s: DersSabitleri, ad: string): number => {
  const n = sayiSabiti(s, ad)
  if (!Number.isSafeInteger(n)) throw new RangeError(`train: tamsayı sabit değil: ${ad}`)
  return n
}

/** Kapanmış 1d mumlar → günlük kapanışlar (closeTime < simdi; eski→yeni). Okunamadıysa null. */
export function gunlukKapanislar(mumlar: readonly Mum[] | null, simdiMs: number): GunKapanisi[] | null {
  if (!mumlar) return null
  return mumlar.filter((m) => m.closeTime < simdiMs && m.close > 0).map((m) => [m.closeTime, m.close] as GunKapanisi).sort((a, b) => a[0] - b[0])
}

/**
 * Tur açma (§3.11 uç bağı): oyuncunun gövdesi `.strict()` (gün listesi gönderemez) → sunucu kapanmış 1d kapanışları
 * (`GOSTERGE_PENCERE` max; X22 N3: geçmişi kısa sembolde listelemeden bu yana olanlar; X49: `GOSTERGE_PENCERE` min altıysa 409 ayrıntısında gerçek gün sayısı) okur, iç karara ekler. Okunamazsa 409 MARKET_OFFLINE (ara hâl 2: gösterge yok, BAŞLAT kilitli).
 */
export async function p14IstemciTurAc(b: {
  sabitler: DersSabitleri
  karar: Record<string, unknown>
  simdiMs: number
  kapanmisMumlar(sembol: string, aralik: string, n: number, kisaGecmis?: boolean): Promise<Mum[] | null>
}): Promise<{ eylem: 'ac'; karar: P14IcKarari }> {
  const k = P14KarariSemasi.safeParse(b.karar)
  if (!k.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid plan', { hatalar: k.error.issues.map((i) => i.path.join('.') || i.code) })
  const s = p14Sabitleri(b.sabitler)
  const gunler = gunlukKapanislar(await b.kapanmisMumlar(k.data.sembol, '1d', s.pencere.max, true), b.simdiMs)
  if (!gunler || gunler.length < s.pencere.min) throw new TrainHatasi('MARKET_OFFLINE', 'No valuation gauge yet', { neden: 'GOSTERGE_YOK', gun: gunler?.length ?? 0 })
  return { eylem: 'ac', karar: { ...k.data, gunler } }
}

/** Önizlemenin göstergesi (sembol + canlı fiyat + kapanmış günler); yoksa null. */
export function p14Gostergesi(gunler: readonly GunKapanisi[] | null, canli: CanliFiyat | null, simdiMs: number, s: P14Sabitleri) {
  if (!gunler || !canli || !(canli.fiyat > 0)) return null
  const g = degerlemePuani(gunler, canli.fiyat, simdiMs, s.pencere)
  if (!g) return null
  return { puan: g.puan, bolge: gostergeBolgesi(g.puan, s.alimBolgesi), gun: g.gun, pay: { gentle: hizPayi(g.puan, false, s), catch: hizPayi(g.puan, true, s) } }
}

/**
 * `GET /sefer/:id/onizleme` (P14): kurulum seçimi `dogrula` ile (seçenek dışı 400); verilmeyen alan `CFG_*`, başlangıç ilk
 * `BASLANGICLAR`. Gösterge seçili sembolün kapanmış günlerinden + canlı fiyattan (istemci hesaplamaz). Şema `train.schema.ts`.
 */
export async function p14Onizlemesi(b: {
  sabitler: DersSabitleri
  sorgu: Record<string, unknown>
  simdiMs: number
  kapanmisMumlar(sembol: string, aralik: string, n: number, kisaGecmis?: boolean): Promise<Mum[] | null>
  canli(sembol: string): Promise<CanliFiyat | null>
}): Promise<Record<string, unknown>> {
  const q = P14OnizlemeSorgusuSemasi.safeParse(b.sorgu)
  if (!q.success) throw new TrainHatasi('INVALID_DECISION', 'query: sembol, tutar, adim, aralik, baslangic only', { alanlar: q.error.issues.map((i) => i.path.join('.')) })
  const sb = b.sabitler, s = p14Sabitleri(sb)
  const varsayilan = { sembol: metinSabiti(sb, 'CFG_SYM'), tutar: tamsayiSabiti(sb, 'CFG_AMOUNT'), adim: tamsayiSabiti(sb, 'CFG_N'), aralik: metinSabiti(sb, 'CFG_IV'), baslangic: s.baslangiclar[0] as P14Karari['baslangic'] }
  const plan = { ...varsayilan, ...q.data }
  p14Kalibi.dogrula(sb, { ...plan, secim: 'flat', gunler: [] }) // seçenek dışı → 400 (hatalar: alan adları)
  const [canlilar, mumlar] = await Promise.all([Promise.all(s.semboller.map((x) => b.canli(x))), b.kapanmisMumlar(plan.sembol, '1d', s.pencere.max, true)])
  const canliHarita = Object.fromEntries(s.semboller.map((x, i) => {
    const c = canlilar[i]
    return [x, c && c.sembol === x && c.fiyat > 0 ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null]
  }))
  const secili = canliHarita[plan.sembol] ? { sembol: plan.sembol, ...canliHarita[plan.sembol]! } : null
  const aralikMs = P14_ARALIK_MS[plan.aralik]!
  // Düz planın ücreti (pilot :543): kalıbın dolum kuralı — adım tutarı nakit ÷ adım, son adım kalanı alır; ücret dolum başına cent.
  let harcanan = 0, duzUcretP1x = 0
  for (let k = 0; k < plan.adim; k += 1) {
    const usd = k === plan.adim - 1 ? plan.tutar - harcanan : plan.tutar / plan.adim
    harcanan += usd
    duzUcretP1x += Math.round(usd * s.fee * 100)
  }
  return P14OnizlemeDtoSemasi.parse({
    kalip: 'zamana-yayma', kip: P14_KIP, plan, varsayilan,
    secenekler: { semboller: s.semboller, tutarlar: s.tutarlar, adimlar: s.adimlar, araliklar: s.araliklar, baslangiclar: s.baslangiclar },
    duzUsd: plan.tutar / plan.adim, ucret: { duz: duzUcretP1x / 100 }, ucretOrani: s.fee, aralikMs, bitisMs: b.simdiMs + plan.adim * aralikMs,
    gosterge: p14Gostergesi(gunlukKapanislar(mumlar, b.simdiMs), secili, b.simdiMs, s),
    canli: canliHarita,
  })
}
