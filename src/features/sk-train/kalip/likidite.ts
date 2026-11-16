/**
 * TRAIN · KALIP `likidite` — P07 (kavram A017) · TS-2f (2026-10-02)
 * TRAIN-MIMARI-NOTU §3.6 tablo satırı: mum yok (depth 100/500) · oyuncu yokken
 * sunucu bir şey yapmaz (anlık) · dolum defterin GERÇEK kademelerinden, %0,1.
 *
 * DERS (pilot `icerik/pilotlar/P07-A017-likidite.html`; içerik DEĞİŞMEZ, KARAR 10):
 *   Üç grup (derin · orta · sığ), her grupta defteri dolu İLK aday (depth-100,
 *   ≥ SECIM_MIN_ALIS alış + ≥ 1 satış). Oyuncu her parite için TUTAR'lık satışın
 *   kaymasını MERDIVEN'den tahmin eder ve kilitler; KILIT_SN sonra gerçek
 *   depth-500 defteri yürünür: tutar orta fiyattan coin'e çevrilir, alışlara
 *   üstten satılır (fiyat önceliği, EKGDYMMW). Puan YALNIZ kaymaya göre (ücret
 *   puanı değiştirmez); sıra = tahmin sırası kayma sırasıyla aynı mı — eşit
 *   tahminde grup sırası kalır (pilotun kararlı sıralaması, vektörde sınır).
 *   Ücret = brüt gelir × FEE (KARAR 3; pilot `fee=got*FEE`).
 *
 * TUR MAKİNESİ (`BellekTurMotoru`; DB eşi TS-1):
 *   turAc ............ → BEKLIYOR · sunucu pariteleri seçti (kanıt: depth-100
 *                        sonuçları), gösterim sırası karıştırıldı; karar yok.
 *   kararVer 'kilit' . → ACIK · tahminler + kilit anı (OYUNCUNUN kararı; seri günü).
 *   kararVer 'dolum' . → KAPANDI · kilitten KILIT_SN sonra alınmış gerçek defterler.
 *                        Defterlerden biri boşsa VOID (pilot: "dolumda OFFLINE ·
 *                        tur puanlanmadı").
 *   ilerlet .......... → değişiklik yok: P07 mumla ilerlemez.
 *   Defter hiç alınamazsa işleyici `voidEt` çağırır (KARAR 33: tahmin yok, VOID).
 *
 * PARA (P1X tamsayı; ekranda VIRTUAL $): tur net'i = −(kayma + ücret), üç
 * satışın toplamı. Kayma maliyeti = satılan coin'in orta fiyattan değeri − brüt
 * gelir (defter biterse satılamayan kısım orta fiyattan sayılır; pilot `cost`).
 * Ücret P1X'e `dolardanP1x` ile (terminal yuvarlaması; `dolumUcretiP1x`ın
 * içi) — girdi pilotun kendi `fee` değeri. Ders bakiyesi cüzdana dokunmaz (§3.3).
 *
 * İSTEMCİDE HESAP YOK (§3.11): kayma, puan, sıra, başa baş ve sonuç cümlesinin
 * dalı burada hesaplanır; cümle METNİ ders JSON'unda (`sonucCumleleri`, TS-3).
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok. Defteri, saati, uykuyu ve rastgeleyi
 *   işleyicinin bağımlılıkları verir (üretimde `../derinlik.ts`).
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { dolardanP1x } from '../../sk-cekirdek/para.rules'
import type {
  BellekTur,
  BellekTurMotoru,
  CanliFiyat,
  DersSabitleri,
  KalipAcilisi,
  KalipAdimi,
  KalipDolumu,
  TrainKalibi,
  TurGorunumu,
} from '../kalip.arayuz'
import { TrainHatasi, sayiSabiti } from '../kalip.arayuz'

// ─── Sabitler (ders JSON `sabitler`; değerler pilottan, kaynak izi kodlu) ────

/** Spot USDT paritesi (GRUP adayları; URL'ye girmeden önce süzülür). */
export const SEMBOL_DESENI = /^[A-Z0-9]{2,16}USDT$/

/**
 * "Defter bitti" kayan nokta toleransı — pilot `out=qty>1e-12` (yuru, :289).
 * Ders sabiti değil, hesabın parçası; birebir kalır.
 */
export const DEFTER_BITTI_ESIGI = 1e-12

export interface LikiditeSabitleri {
  /** FEE — UCT88WB1 (KARAR 3). */
  fee: number
  /** TUTAR — her satışın VIRTUAL $ tutarı (BK69CW0G). */
  tutar: number
  /** KILIT_SN × 1000 — kilitten dolum defterine bekleme (EP3NEJB4). */
  kilitMs: number
  /** MERDIVEN — tahmin basamakları, % (EP3NEJB4). */
  merdiven: readonly number[]
  /** PUAN_TAVAN · PUAN_EGIM — p = round(max(0, TAVAN − EGIM·|log10(g/a)|)) (EP3NEJB4). */
  puanTavan: number
  puanEgim: number
  /** KAYMA_TABAN — a = max(kayma, TABAN); "<0,001%" alt sınırı (EP3NEJB4). */
  kaymaTaban: number
  /** TUR — seferin tur sayısı ("n/3", EP3NEJB4). */
  tur: number
  /** CUMLE_KAT — sonuç cümlesinde "üçü de N× içinde" eşiği (EP3NEJB4). */
  cumleKat: number
  /** GRUP — derin | orta | sığ aday listeleri (FKFSJ7D8). */
  grup: readonly (readonly string[])[]
  /** SECIM_LIMIT · DOLUM_LIMIT — depth limitleri (FKPPYCCG). */
  secimLimit: number
  dolumLimit: number
  /** SECIM_MIN_ALIS — adayın defteri "dolu": ≥ N alış + ≥ 1 satış (FKFSJ7D8). */
  secimMinAlis: number
}

function metinSabiti(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string') throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return s.deger
}

function pozitifTamsayi(sabitler: DersSabitleri, ad: string): number {
  const n = sayiSabiti(sabitler, ad)
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`train: ${ad} pozitif tamsayı olmalı`)
  return n
}

function pozitif(sabitler: DersSabitleri, ad: string): number {
  const n = sayiSabiti(sabitler, ad)
  if (!(n > 0)) throw new RangeError(`train: ${ad} pozitif olmalı`)
  return n
}

/** Ders sabitlerini oku ve doğrula (eksik/bozuk sabit = hata; sabit uydurulmaz). */
export function likiditeSabitleri(sabitler: DersSabitleri): LikiditeSabitleri {
  const merdiven = metinSabiti(sabitler, 'MERDIVEN').split(',').map(Number)
  if (merdiven.some((m, i) => !Number.isFinite(m) || !(m > 0) || (i > 0 && m <= merdiven[i - 1]))) {
    throw new RangeError('train: MERDIVEN artan pozitif sayılar olmalı')
  }
  const grup = metinSabiti(sabitler, 'GRUP').split('|').map((g) => g.split(','))
  if (grup.some((g) => g.some((s) => !SEMBOL_DESENI.test(s)))) throw new RangeError('train: GRUP sembolleri geçersiz')
  const fee = sayiSabiti(sabitler, 'FEE')
  if (!(fee >= 0)) throw new RangeError('train: FEE ≥ 0 olmalı')
  const kilitSn = sayiSabiti(sabitler, 'KILIT_SN')
  if (!(kilitSn >= 0)) throw new RangeError('train: KILIT_SN ≥ 0 olmalı')
  const kaymaTaban = pozitif(sabitler, 'KAYMA_TABAN')
  const cumleKat = sayiSabiti(sabitler, 'CUMLE_KAT')
  if (!(cumleKat > 1)) throw new RangeError('train: CUMLE_KAT > 1 olmalı')
  return {
    fee,
    tutar: pozitif(sabitler, 'TUTAR'),
    kilitMs: kilitSn * 1000,
    merdiven,
    puanTavan: pozitif(sabitler, 'PUAN_TAVAN'),
    puanEgim: pozitif(sabitler, 'PUAN_EGIM'),
    kaymaTaban,
    tur: pozitifTamsayi(sabitler, 'TUR'),
    cumleKat,
    grup,
    secimLimit: pozitifTamsayi(sabitler, 'SECIM_LIMIT'),
    dolumLimit: pozitifTamsayi(sabitler, 'DOLUM_LIMIT'),
    secimMinAlis: pozitifTamsayi(sabitler, 'SECIM_MIN_ALIS'),
  }
}

/**
 * Sefer ayarı: hedef tur = TUR; başlangıç = **0** (DERSLER KARAR 39: TUTAR tur
 * başına satış tutarıdır, bakiye değil — P07'de taşınan bakiye yok; `bakiyeP1x`
 * = Σ tur net = çıkış maliyetlerinin toplamı, istemci "NET" çizer).
 */
export function likiditeSeferAyari(sabitler: DersSabitleri): { hedefTur: number; baslangicP1x: number } {
  const s = likiditeSabitleri(sabitler)
  return { hedefTur: s.tur, baslangicP1x: 0 }
}

// ─── Defter (Binance depth; sayıya çevrilmiş) ───────────────────────────────

export type Kademe = readonly [fiyat: number, adet: number]
export interface DefterGirdisi {
  readonly bids: readonly Kademe[]
  readonly asks: readonly Kademe[]
}
/** Alınmış canlı defter (`derinlik.ts`). `alindiMs` = cevabın geldiği an (Binance spot depth zaman damgası taşımaz). */
export interface CanliDefter extends DefterGirdisi {
  sembol: string
  limit: number
  alindiMs: number
  /** Cevabı veren kaynak ("data-api.binance.vision" | "api.binance.com"). */
  kaynak: string
  lastUpdateId: number
}
/** Derinlik isteğinin sonucu: defter VAR · sembol yok (HTTP 4xx) · OFFLINE (bağlantı / hız sınırı / bozuk gövde). */
export type DerinlikSonucu =
  | { durum: 'VAR'; defter: CanliDefter }
  | { durum: 'SEMBOL_YOK'; http: number }
  | { durum: 'OFFLINE'; sebep: 'BAG' | 'HIZ_SINIRI' | 'BOZUK' }

/**
 * Defter biçimi: her kademe sonlu pozitif fiyat + adet; alışlar azalan,
 * satışlar artan (aynı fiyat iki kez yok); en iyi alış < en iyi satış.
 * Bozuksa sebep, değilse null. Boş taraf biçim hatası DEĞİL (dolumda VOID).
 */
export function defterBiciminiDenetle(book: DefterGirdisi): string | null {
  for (const [ad, taraf, yon] of [['bids', book.bids, -1], ['asks', book.asks, 1]] as const) {
    for (let i = 0; i < taraf.length; i++) {
      const [p, q] = taraf[i]
      if (!Number.isFinite(p) || !Number.isFinite(q) || !(p > 0) || !(q > 0)) return `${ad}[${i}] sonlu pozitif değil`
      if (i > 0 && (p - taraf[i - 1][0]) * yon <= 0) return `${ad} sıralı değil (${i})`
    }
  }
  if (book.bids.length && book.asks.length && !(book.bids[0][0] < book.asks[0][0])) return 'defter kesişik (alış ≥ satış)'
  return null
}

// ─── Saf hesap (pilotun fonksiyonları; vektör = pilotun çıktısı) ────────────

/** Pilot `yuru` (P07 :281-294) — alanlar ve işlem sırası birebir (kayan nokta eşit çıkar). */
export interface Yuruyus {
  mid: number
  avg: number | null
  last: number | null
  lv: number
  part: number
  out: boolean
  got: number
  sold: number
  slip: number | null
  push: number | null
  cost: number
  fee: number
  net: number
  tot: number
  filledUsd: number
  spread: number
}

/**
 * Defter yürüyüşü: `usd` orta fiyattan coin'e çevrilir, alışlara üstten
 * satılır. cost = kayma maliyeti (dolan kısmın ortadaki değeri − brüt gelir;
 * defter bittiyse kalan orta fiyattan), fee = brüt × oran, net = brüt − ücret,
 * tot = kayma + ücret. Alış ya da satış tarafı boşsa null.
 */
export function defterYuru(book: DefterGirdisi, usd: number, oran: number): Yuruyus | null {
  if (!book || !book.bids.length || !book.asks.length) return null
  const mid = (book.bids[0][0] + book.asks[0][0]) / 2
  let qty = usd / mid
  let got = 0
  let sold = 0
  let lv = 0
  let last: number | null = null
  let part = 0
  for (const [p, q] of book.bids) {
    if (qty <= 0) break
    lv++
    last = p
    const take = Math.min(q, qty)
    got += take * p
    sold += take
    qty -= take
    part = take / q
  }
  const avg = sold ? got / sold : null
  const out = qty > DEFTER_BITTI_ESIGI
  const cost = usd - got - (out ? qty * mid : 0)
  const fee = got * oran
  return {
    mid, avg, last, lv, part, out, got, sold,
    slip: avg ? (1 - avg / mid) * 100 : null,
    push: last ? (1 - last / mid) * 100 : null,
    cost, fee, net: got - fee, tot: cost + fee, filledUsd: sold * mid,
    spread: (book.asks[0][0] / book.bids[0][0] - 1) * 100,
  }
}

/**
 * Pilot `basabas` (:298): satılan coin sabitken defter k katına çıksa net 0
 * kaybı için k = TUTAR ÷ net; % = (k − 1)·100, $ = orta × (k − 1). Defter
 * bittiyse ya da net ≤ 0 ise tanımsız (null).
 */
export function basaBas(x: Yuruyus | null, usd: number): { p: number; d: number } | null {
  if (!x || x.out || !(x.net > 0) || !x.mid) return null
  const k = usd / x.net
  return { p: (k - 1) * 100, d: x.mid * (k - 1) }
}

/** Pilot puanı (:416): a = max(kayma, KAYMA_TABAN); p = round(max(0, TAVAN − EGIM·|log10(g/a)|)). */
export function tahminPuani(g: number, slip: number | null, s: Pick<LikiditeSabitleri, 'kaymaTaban' | 'puanTavan' | 'puanEgim'>): { a: number; p: number } {
  const a = Math.max(slip ?? 0, s.kaymaTaban)
  return { a, p: Math.round(Math.max(0, s.puanTavan - s.puanEgim * Math.abs(Math.log10(g / a)))) }
}

/** Bir paritenin tur satırı (pilotun `v` nesnesi + P1X karşılıkları + başa baş). */
export interface ParitSonucu {
  sym: string
  g: number
  slip: number
  push: number | null
  lv: number
  part: number
  cost: number
  fee: number
  net: number
  tot: number
  out: boolean
  /** a ÷ g: > 1 defter tahminden çok kaydırdı, < 1 az. */
  kat: number
  p: number
  got: number
  sold: number
  avg: number
  last: number | null
  mid: number
  spread: number
  filledUsd: number
  basabas: { p: number; d: number } | null
  kaymaP1x: number
  ucretP1x: number
  toplamP1x: number
}

/**
 * Sonuç cümlesinin DALI ve girdileri (pilot `cumle`, :458-478). Metin ders
 * JSON'unda; burada yalnız hangi cümle, hangi parite, hangi oran:
 *   ikiKatIcinde — en kötü sapma CUMLE_KAT'ın içinde
 *   kaymaFazla   — en kötü sapmada defter tahminden ÇOK kaydırdı (kat ≥ 1)
 *   kaymaAz      — en kötü sapmada defter tahminden AZ kaydırdı (kat < 1)
 */
export interface SonucCumlesi {
  anahtar: 'ikiKatIcinde' | 'kaymaFazla' | 'kaymaAz'
  /** En çok kayan (ince) · en az kayan (kalın) · en kötü tahmin edilen parite. */
  ince: string
  kalin: string
  kotu: string
  /** İnce kayması ÷ max(kalın kayması, KAYMA_TABAN) — "aynı para, N× itiş". */
  oran: number
  /** Kalın kayması < KAYMA_TABAN: oran alt sınırdır (">") ve kalın "kıpırdamadı" cümlesi. */
  kalinKipirdamadi: boolean
  /** En kötü sapma, 1'den büyük yöne çevrilmiş (N× fazla / az). */
  kat: number
  /** Kat alt sınırdır (">"): kayma tabanın altında ve tahmin fazlaydı. */
  katAltSinir: boolean
  /** Kalın paritenin cümlesi ayrıca söylenir mi (ikiKatIcinde'de hep; değilse kötü ≠ kalın ise). */
  kalinAyri: boolean
}

export function sonucCumlesi(v: readonly ParitSonucu[], s: Pick<LikiditeSabitleri, 'kaymaTaban' | 'cumleKat'>): SonucCumlesi {
  const ince = v.reduce((a, x) => (x.slip > a.slip ? x : a))
  const kalin = v.reduce((a, x) => (x.slip < a.slip ? x : a))
  const kotu = v.reduce((a, x) => (Math.abs(Math.log10(x.kat)) > Math.abs(Math.log10(a.kat)) ? x : a))
  const ikiKat = Math.abs(Math.log10(kotu.kat)) < Math.log10(s.cumleKat)
  return {
    anahtar: ikiKat ? 'ikiKatIcinde' : kotu.kat >= 1 ? 'kaymaFazla' : 'kaymaAz',
    ince: ince.sym,
    kalin: kalin.sym,
    kotu: kotu.sym,
    oran: ince.slip / Math.max(kalin.slip, s.kaymaTaban),
    kalinKipirdamadi: kalin.slip < s.kaymaTaban,
    kat: kotu.kat >= 1 ? kotu.kat : 1 / kotu.kat,
    katAltSinir: kotu.slip < s.kaymaTaban && kotu.kat < 1,
    kalinAyri: ikiKat || kotu.sym !== kalin.sym,
  }
}

export interface LikiditeTurSonucu {
  tutar: number
  kilitMs: number
  dolumMs: number
  semboller: ParitSonucu[]
  puan: number
  puanTavani: number
  /** Tahmin sırası (artan) = kayma sırası (artan); eşit tahminde grup sırası. */
  sira: boolean
  cumle: SonucCumlesi
  kaymaP1x: number
  ucretP1x: number
}

/**
 * Turu puanla. `semboller` GRUP sırasında (derin → sığ), `yuruyusler` aynı
 * sırada ve hepsi dolu. Sıralama kararlıdır (eşit tahmin grup sırasını korur).
 */
export function turuPuanla(
  semboller: readonly string[],
  tahminler: Readonly<Record<string, number>>,
  yuruyusler: readonly Yuruyus[],
  s: LikiditeSabitleri,
  zaman: { kilitMs: number; dolumMs: number },
): LikiditeTurSonucu {
  const v: ParitSonucu[] = semboller.map((sym, i) => {
    const w = yuruyusler[i]
    if (w.slip === null || w.avg === null) throw new RangeError(`train: ${sym} dolumsuz yürüyüş`)
    const g = tahminler[sym]
    const { a, p } = tahminPuani(g, w.slip, s)
    const kaymaP1x = dolardanP1x(w.cost)
    const ucretP1x = dolardanP1x(w.fee)
    return {
      sym, g, slip: w.slip, push: w.push, lv: w.lv, part: w.part, cost: w.cost, fee: w.fee, net: w.net, tot: w.tot,
      out: w.out, kat: a / g, p, got: w.got, sold: w.sold, avg: w.avg, last: w.last, mid: w.mid, spread: w.spread,
      filledUsd: w.filledUsd, basabas: basaBas(w, s.tutar), kaymaP1x, ucretP1x, toplamP1x: kaymaP1x + ucretP1x,
    }
  })
  const sirG = [...v].sort((x, y) => x.g - y.g).map((x) => x.sym).join()
  const sirA = [...v].sort((x, y) => x.slip - y.slip).map((x) => x.sym).join()
  return {
    tutar: s.tutar,
    kilitMs: zaman.kilitMs,
    dolumMs: zaman.dolumMs,
    semboller: v,
    puan: v.reduce((t, x) => t + x.p, 0),
    puanTavani: s.puanTavan * v.length,
    sira: sirG === sirA,
    cumle: sonucCumlesi(v, s),
    kaymaP1x: v.reduce((t, x) => t + x.kaymaP1x, 0),
    ucretP1x: v.reduce((t, x) => t + x.ucretP1x, 0),
  }
}

// ─── Parite seçimi ──────────────────────────────────────────────────────────

/** Bir adayın depth-SECIM_LIMIT sonucu (seçimin kanıtı, tur kararında saklanır). */
export const SecimKanitiSemasi = z
  .object({
    sembol: z.string().regex(SEMBOL_DESENI),
    sonuc: z.enum(['VAR', 'SEMBOL_YOK']),
    alis: z.number().int().min(0),
    satis: z.number().int().min(0),
    alindiMs: z.number().int().nullable(),
  })
  .strict()
export type SecimKaniti = z.infer<typeof SecimKanitiSemasi>

/** Adayın defteri "dolu" mu (pilot :316: ≥ SECIM_MIN_ALIS alış ve ≥ 1 satış). */
export function adayDoluMu(k: Pick<SecimKaniti, 'sonuc' | 'alis' | 'satis'>, minAlis: number): boolean {
  return k.sonuc === 'VAR' && k.alis >= minAlis && k.satis >= 1
}

/**
 * Pilot `sec()` (:311-321): her grupta sırayla aday; defteri dolu İLK aday
 * seçilir; sembol yok ya da ince defter → sıradaki aday. Kanıtı olmayan aday
 * görülünce o grup biter. Sonuç GRUP sırasında.
 */
export function pariteSec(grup: readonly (readonly string[])[], secim: readonly SecimKaniti[], minAlis: number): string[] {
  const out: string[] = []
  for (const g of grup) {
    for (const s of g) {
      const k = secim.find((x) => x.sembol === s)
      if (!k) break
      if (adayDoluMu(k, minAlis)) {
        out.push(s)
        break
      }
    }
  }
  return out
}

/** Pilot `karistir` (:322) — Fisher–Yates; rastgele kaynak enjekte. */
export function karistir<T>(dizi: readonly T[], rastgele: () => number): T[] {
  const a = dizi.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rastgele() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ─── Kararlar (Zod) ─────────────────────────────────────────────────────────

const Sembol = z.string().regex(SEMBOL_DESENI)

/** turAc kararı — SUNUCU kurar (seçim kanıtı + gösterim sırası); oyuncu gövdesi boştur. */
export const LikiditeAcilisKarariSemasi = z.object({ secim: z.array(SecimKanitiSemasi).min(1), sira: z.array(Sembol).min(1) }).strict()
export type LikiditeAcilisKarari = z.infer<typeof LikiditeAcilisKarariSemasi>

/** OYUNCU gövdeleri (uç): tur açarken boş · kilitte yalnız tahminler (defter/saat gönderemez). */
export const OyuncuTurGovdesiSemasi = z.object({}).strict()
export const OyuncuKilitGovdesiSemasi = z.object({ tahminler: z.record(Sembol, z.number()) }).strict()

const KademeSemasi = z.tuple([z.number(), z.number()])
const CanliDefterSemasi = z
  .object({
    sembol: Sembol,
    limit: z.number().int(),
    alindiMs: z.number().int(),
    kaynak: z.string().min(1),
    lastUpdateId: z.number().int(),
    bids: z.array(KademeSemasi),
    asks: z.array(KademeSemasi),
  })
  .strict()

/** Tur içi kararlar: 'kilit' (oyuncu) · 'dolum' (işleyici, gerçek defterlerle). */
const IcKararSemasi = z.discriminatedUnion('asama', [
  z.object({ asama: z.literal('kilit'), tahminler: z.record(Sembol, z.number()) }).strict(),
  z.object({ asama: z.literal('dolum'), defterler: z.array(CanliDefterSemasi).min(1) }).strict(),
])

export function ayristir<T extends z.ZodTypeAny>(sema: T, veri: unknown, ne: string): z.infer<T> {
  const r = sema.safeParse(veri)
  if (!r.success) throw new TrainHatasi('INVALID_DECISION', `Invalid ${ne}`, { sorunlar: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) })
  return r.data
}

/** Tur durum verisi (DB: tur satırının yanında; istemciye `sonuc` gider). */
export interface LikiditeDurumu {
  asama: 'tahmin' | 'dolum-bekliyor' | 'bitti'
  /** GRUP sırası (derin → sığ). */
  semboller: string[]
  /** Gösterim sırası (karıştırılmış; cevabı sızdırmasın). */
  sira: string[]
  tahminler?: Record<string, number>
  kilitMs?: number
  /** S-P07 · S7: puanlı dolumda (KAPANDI) dolum anı + tur puanı — zil satırı (VOID'de ve eski satırlarda yok). */
  dolum?: { ms: number; puan: number; puanTavani: number }
}

const ayniKume = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join()

// ─── Kalıp ──────────────────────────────────────────────────────────────────

export const likiditeKalibi: TrainKalibi<LikiditeAcilisKarari, LikiditeDurumu> = {
  id: 'likidite',
  canliFiyatGerekir: false,

  dogrula(sabitler: DersSabitleri, karar: unknown): LikiditeAcilisKarari {
    const s = likiditeSabitleri(sabitler)
    const k = ayristir(LikiditeAcilisKarariSemasi, karar, 'round opening')
    const semboller = pariteSec(s.grup, k.secim, s.secimMinAlis)
    if (!semboller.length) throw new TrainHatasi('INVALID_DECISION', 'No pair has a filled book')
    if (!ayniKume(k.sira, semboller)) throw new TrainHatasi('INVALID_DECISION', 'Display order is not the chosen pairs', { semboller, sira: k.sira })
    return k
  },

  ac(sabitler: DersSabitleri, karar: LikiditeAcilisKarari, _canli: CanliFiyat | null): KalipAcilisi<LikiditeDurumu> {
    const s = likiditeSabitleri(sabitler)
    const semboller = pariteSec(s.grup, karar.secim, s.secimMinAlis)
    // S-P07 (a): tur satırının sembolü GÖSTERİM sırasıyla (grup sırası — derin → sığ — cevabı sızdırırdı).
    return { durum: 'BEKLIYOR', sembol: karar.sira.join(','), aralik: '-', dolumlar: [], durumVerisi: { asama: 'tahmin', semboller, sira: [...karar.sira] } }
  },

  ilerlet(_sabitler: DersSabitleri, tur: TurGorunumu<LikiditeAcilisKarari, LikiditeDurumu>, _mumlar: readonly Mum[]): KalipAdimi<LikiditeDurumu> {
    // P07 mumla ilerlemez: sonuç yalnız kilitten sonraki defterden doğar.
    return { durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }
  },

  kararVer(
    sabitler: DersSabitleri,
    tur: TurGorunumu<LikiditeAcilisKarari, LikiditeDurumu>,
    karar: unknown,
    _canli: CanliFiyat | null,
    simdiMs: number,
  ): KalipAdimi<LikiditeDurumu> {
    const s = likiditeSabitleri(sabitler)
    const k = ayristir(IcKararSemasi, karar, 'decision')
    const dv = tur.durumVerisi

    if (k.asama === 'kilit') {
      if (tur.durum !== 'BEKLIYOR' || dv.asama !== 'tahmin') throw new TrainHatasi('WINDOW_CLOSED', 'Guesses are already locked')
      if (!ayniKume(Object.keys(k.tahminler), dv.semboller)) {
        throw new TrainHatasi('INVALID_DECISION', 'One guess per pair', { semboller: dv.semboller })
      }
      const tahminler: Record<string, number> = {}
      for (const sym of dv.semboller) {
        const g = k.tahminler[sym]
        if (!s.merdiven.includes(g)) throw new TrainHatasi('INVALID_DECISION', 'Guess is not on the ladder', { sembol: sym, tahmin: g })
        tahminler[sym] = g
      }
      return { durum: 'ACIK', dolumlar: [], durumVerisi: { ...dv, asama: 'dolum-bekliyor', tahminler, kilitMs: simdiMs } }
    }

    // 'dolum' — yalnız işleyici (oyuncu gövdesi defter taşıyamaz)
    if (tur.durum !== 'ACIK' || dv.asama !== 'dolum-bekliyor' || dv.kilitMs === undefined || !dv.tahminler) {
      throw new TrainHatasi('INVALID_DECISION', 'No locked guesses to fill')
    }
    const enErken = dv.kilitMs + s.kilitMs
    if (!ayniKume(k.defterler.map((d) => d.sembol), dv.semboller)) throw new TrainHatasi('INVALID_DECISION', 'One book per pair')
    const defterler = dv.semboller.map((sym) => k.defterler.find((d) => d.sembol === sym)!)
    for (const d of defterler) {
      if (d.limit !== s.dolumLimit) throw new TrainHatasi('INVALID_DECISION', 'Fill book depth', { sembol: d.sembol, limit: d.limit })
      // kilitten KILIT_SN önce alınmış (ya da gelecekten gelen) defter dolum veremez
      if (d.alindiMs < enErken || d.alindiMs > simdiMs) throw new TrainHatasi('INVALID_DECISION', 'Fill book outside the fill window', { sembol: d.sembol, alindiMs: d.alindiMs, enErken })
      const bozuk = defterBiciminiDenetle(d)
      if (bozuk) throw new TrainHatasi('INVALID_DECISION', 'Malformed book', { sembol: d.sembol, bozuk })
    }
    const bitti: LikiditeDurumu = { ...dv, asama: 'bitti' }
    const bos = defterler.find((d) => !d.bids.length || !d.asks.length)
    if (bos) return { durum: 'VOID', dolumlar: [], durumVerisi: bitti, sonuc: { void: 'empty-book', sembol: bos.sembol } }

    const yuruyusler = defterler.map((d) => defterYuru(d, s.tutar, s.fee)!)
    const sonuc = turuPuanla(dv.semboller, dv.tahminler, yuruyusler, s, { kilitMs: dv.kilitMs, dolumMs: Math.max(...defterler.map((d) => d.alindiMs)) })
    const dolumlar: KalipDolumu[] = sonuc.semboller.map((x, i) => ({
      zamanMs: defterler[i].alindiMs,
      fiyat: x.avg,
      adet: x.sold,
      yon: 'SELL',
      ucretP1x: x.ucretP1x,
      kaynak: `depth-${defterler[i].limit}:${defterler[i].alindiMs}`,
    }))
    return {
      durum: 'KAPANDI',
      dolumlar,
      durumVerisi: { ...bitti, dolum: { ms: sonuc.dolumMs, puan: sonuc.puan, puanTavani: sonuc.puanTavani } },
      netP1x: -(sonuc.kaymaP1x + sonuc.ucretP1x),
      sonuc: sonuc as unknown as Record<string, unknown>,
    }
  },
}

// ─── Uç işleyicisi (bellek içi tur motoruna karşı; DB eşi TS-1) ─────────────

export interface LikiditeBagimliliklari {
  /** Gerçek defter (üretimde `derinlik.ts` › `derinlikAl`). */
  derinlik: (sembol: string, limit: number, secenek: { enErkenMs?: number }) => Promise<DerinlikSonucu>
  saat: () => number
  uyu: (ms: number) => Promise<void>
  /** [0, 1) — yalnız gösterim sırası. */
  rastgele: () => number
}

function seferSabitleri(motor: BellekTurMotoru, seferId: string): DersSabitleri {
  const sefer = motor.seferler.get(seferId)
  if (!sefer) throw new RangeError(`train: sefer yok: ${seferId}`)
  return sefer.sabitler
}

/**
 * POST /sefer/:id/tur `{ kalip: 'likidite', karar: {} }` — pariteleri seç
 * (depth-SECIM_LIMIT, pilot sırası), turu BEKLIYOR aç. Bağlantı yoksa ya da
 * hiçbir grupta dolu defter yoksa tur AÇILMAZ: 409 MARKET_OFFLINE.
 */
export async function likiditeTurAc(
  motor: BellekTurMotoru,
  g: { seferId: string; govde: unknown; idemKey: string },
  dep: LikiditeBagimliliklari,
): Promise<BellekTur> {
  ayristir(OyuncuTurGovdesiSemasi, g.govde, 'round body')
  const karar = await likiditeAcisKarari(seferSabitleri(motor, g.seferId), dep)
  return motor.turAc({ seferId: g.seferId, kalip: 'likidite', karar, canli: null, idemKey: g.idemKey, oyuncuKarari: false })
}

/**
 * Bir grubun adayları, pilot sırasıyla ve SIRAYLA (`sec()` :311-321): defteri
 * dolu ilk adayda durur. Bağlantı yoksa (OFFLINE) grup o adayda 409 ile biter.
 */
async function grupAdaylari(
  grup: readonly string[],
  s: Pick<LikiditeSabitleri, 'secimLimit' | 'secimMinAlis'>,
  dep: Pick<LikiditeBagimliliklari, 'derinlik'>,
): Promise<SecimKaniti[]> {
  const out: SecimKaniti[] = []
  for (const sembol of grup) {
    const r = await dep.derinlik(sembol, s.secimLimit, {})
    if (r.durum === 'OFFLINE') throw new TrainHatasi('MARKET_OFFLINE', 'Order book unavailable', { sembol, sebep: r.sebep })
    const k: SecimKaniti =
      r.durum === 'VAR'
        ? { sembol, sonuc: 'VAR', alis: r.defter.bids.length, satis: r.defter.asks.length, alindiMs: r.defter.alindiMs }
        : { sembol, sonuc: 'SEMBOL_YOK', alis: 0, satis: 0, alindiMs: null }
    out.push(k)
    if (adayDoluMu(k, s.secimMinAlis)) break
  }
  return out
}

/**
 * Açılış kararını SUNUCU kurar (TS-K: bellek ikizi ve DB yolu aynı fonksiyon):
 * pariteleri seç (depth-SECIM_LIMIT, pilot sırası) + gösterim sırası.
 * Bağlantı yoksa ya da hiçbir grupta dolu defter yoksa 409 MARKET_OFFLINE.
 *
 * X297 (2026-11-16, ölçüldü: gerçek Binance, sıcak soket 1145–1286 ms, soğuk
 * 3216–3409 ms; 4 istek × ≈ 285 ms ARKA ARKAYA): GRUPLAR birbirinden bağımsız
 * → AYNI ANDA sorulur; grup İÇİ sıra (dolu ilk adayda dur) aynen → sorulan
 * aday kümesi, istek sayısı ve ağırlık (depth-100 = 5) DEĞİŞMEZ; seçim kanıtı
 * yine grup sırasında. Hata aynen: grup sırasındaki İLK hata (sıralı yolun
 * fırlatacağı hata) fırlatılır, önceki gruplar bitince hemen; sonraki grupların
 * hatası yutulur (işlenmemiş ret yok). Zaman aşımı `derinlik`in kendisinde.
 */
export async function likiditeAcisKarari(
  sabitler: DersSabitleri,
  dep: Pick<LikiditeBagimliliklari, 'derinlik' | 'rastgele'>,
): Promise<LikiditeAcilisKarari> {
  const s = likiditeSabitleri(sabitler)
  const gruplar = s.grup.map((grup) => grupAdaylari(grup, s, dep))
  for (const g of gruplar) g.catch(() => undefined) // sırası gelmeden reddeden grup «unhandled rejection» olmasın; ret aşağıda sırayla okunur
  const secim: SecimKaniti[] = []
  for (const g of gruplar) secim.push(...(await g))
  const semboller = pariteSec(s.grup, secim, s.secimMinAlis)
  if (!semboller.length) throw new TrainHatasi('MARKET_OFFLINE', 'No pair has a filled book', { secim })
  return { secim, sira: karistir(semboller, dep.rastgele) }
}

/**
 * POST /tur/:id/karar `{ karar: { tahminler } }` — kilitle, KILIT_SN bekle,
 * gerçek depth-DOLUM_LIMIT defterlerini al, doldur. Defter alınamazsa tur
 * VOID (KARAR 33; kayıt kalır, seri/ödül yok). Tek istek; cevap kapanmış tur.
 */
export async function likiditeKilitle(
  motor: BellekTurMotoru,
  g: { turId: string; govde: unknown },
  dep: LikiditeBagimliliklari,
): Promise<BellekTur> {
  const tur = motor.kararVer(g.turId, likiditeKilitKarari(g.govde), null)
  const d = await likiditeDolumKarari(seferSabitleri(motor, tur.seferId), tur.durumVerisi as LikiditeDurumu, dep)
  if ('voidNeden' in d) return motor.voidEt(tur.id, d.voidNeden)
  return motor.kararVer(tur.id, d.karar, null)
}

/** Oyuncunun kilit gövdesi → iç karar (oyuncu yalnız tahmin verir; defter/saat GÖNDEREMEZ). */
export function likiditeKilitKarari(govde: unknown): { asama: 'kilit'; tahminler: Record<string, number> } {
  return { asama: 'kilit', tahminler: ayristir(OyuncuKilitGovdesiSemasi, govde, 'guesses').tahminler }
}

/**
 * Kilitten sonra: KILIT_SN bekle, gerçek depth-DOLUM_LIMIT defterlerini al.
 * Defter alınamazsa VOID nedeni (KARAR 33; kayıt kalır, seri/ödül yok).
 * TS-K: bellek ikizi ve DB yolu (`kararSonrasi`) aynı fonksiyon.
 */
export async function likiditeDolumKarari(
  sabitler: DersSabitleri,
  dv: LikiditeDurumu,
  dep: Pick<LikiditeBagimliliklari, 'derinlik' | 'saat' | 'uyu'>,
): Promise<{ karar: { asama: 'dolum'; defterler: CanliDefter[] } } | { voidNeden: string }> {
  const s = likiditeSabitleri(sabitler)
  const enErken = dv.kilitMs! + s.kilitMs
  const bekle = enErken - dep.saat()
  if (bekle > 0) await dep.uyu(bekle)
  const sonuclar = await Promise.all(dv.semboller.map((sembol) => dep.derinlik(sembol, s.dolumLimit, { enErkenMs: enErken })))
  const eksik = sonuclar.findIndex((r) => r.durum !== 'VAR')
  if (eksik >= 0) {
    const r = sonuclar[eksik]
    return { voidNeden: `depth-${s.dolumLimit} unavailable: ${dv.semboller[eksik]} ${r.durum === 'OFFLINE' ? r.sebep : r.durum}` }
  }
  return { karar: { asama: 'dolum', defterler: sonuclar.map((r) => (r as Extract<DerinlikSonucu, { durum: 'VAR' }>).defter) } }
}
