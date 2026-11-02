/**
 * TRAIN · KALIP `tasfiye` — P08 (T004 · teminat ve tasfiye) · TS-2g (2026-10-02)
 * TRAIN-MIMARI-NOTU §3.3 · §3.6 (tablo satırı `tasfiye`) · §3.7 · §3.11.
 *
 * Ders (pilot `icerik/pilotlar/P08-T004-tasfiye.html`, salt okunur; kural
 * kodu ve hesap fonksiyonları AYNEN — DERSLER KARAR 10, ders değişmez):
 *   · Oyuncu izole bir BTCUSDT pozisyonu açar: yön · kaldıraç 1–50 · teminat
 *     $50/100/250. Büyüklük N = M × L, adet Q = N / E.
 *   · Tasfiye çizgisi (Binance izole formülü, `LKP727M5`; MMR `MJDHV22M`):
 *       LONG  E × (1 − 1/L) / (1 − MMR)   (≤ 0 ise 0 — 1× long tasfiye olmaz)
 *       SHORT E × (1 + 1/L) / (1 + MMR)
 *   · Ücret (KARAR 3, `UCT88WB1`): her dolumda dolum tutarının %0,1'i. Açılış
 *     ücreti bakiyeden düşer (teminata dokunmaz, çizgi değişmez); kapanış
 *     ücreti K/Z'den. Tasfiye de çıkış dolumudur (`LKQGRXRH`): ücret = Q ×
 *     çizgi × FEE, kaybedilen teminatın İÇİNDEN; teminat = fiyat kaybı + çıkış
 *     ücreti + kalan bakım payı; net = −teminat − açılış ücreti.
 *   · Açıkken kaldıraç değişir (dolum değil, ücret yok): N sabit, M' = N/L';
 *     ek teminat bakiyeden; yetmezse L' = ⌈N / (M + serbest)⌉ (kısılır);
 *     yeni çizgi şimdiki fiyatı geçiyorsa RED ("seni hemen tasfiye eder").
 *   · Tehlike: çizgiye uzaklık < 1 ATR → uyarı; uyarıdan sonra kapatmak ya da
 *     kaldıraç düşürmek "erken davrandın" (pilot kare 6).
 *   · Başa baş (gösterim): LONG E(1+FEE)/(1−FEE), SHORT E(1−FEE)/(1+FEE).
 *
 * PİYASA (DERSLER KARAR 40, P08-perp): Binance USDⓈ-M BTCUSDT PERPETUAL.
 *   · Dolum (açılış, oyuncunun kapanışı) = perp SON İŞLEM (`canli.fiyat`,
 *     kaynak `perp-son-islem:<a>`); spot fiyat P08'e giremez.
 *   · Tasfiye tetiği = MARK PRICE: oyuncu yokken kapanmış 1m MARK mumu
 *     (`markPriceKlines`), karar anında canlı mark + işlenmemiş dakikaların
 *     mark aralığı (`canli.mark.aralik`). Mark çizgiye değerse borsa tam
 *     çizgide kapatır (`EK1N4HZ1`), kapatan SUNUCU (karardan önce gelir).
 *     Mesafe/uyarı da mark'tan (tetiği ölçen sayı).
 *   · 1m = pilotun kendi kaçan-süre yolu (`gapCheck`: `c.T < lastTick`
 *     atlanır, zaman `max(c.t, lastTick)`); pilot `onTick` → karar anı.
 *   · FUNDING (KARAR 41): pozisyon bir funding anında açıksa ödeme = adet ×
 *     kayıttaki markPrice × gerçek `fundingRate`; oran > 0 LONG öder SHORT
 *     alır, < 0 tersi. Dolum DEĞİL (ücret yok, KARAR 3 dışı); net'e ve
 *     bakiyeye girer. Kaynak: Binance FAQ 360033525031 ("Introduction to
 *     Binance Futures Funding Rates", güncelleme 2026-03-06, erişim
 *     2026-10-03; kaynak izi FNV27F6M): ödeme Futures hesabının
 *     KULLANILABİLİR bakiyesinden düşer; yetmezse pozisyon teminatından →
 *     ancak o zaman çizgi kayar; Binance funding'den ücret almaz; tutar =
 *     mark × adet × oran. An `nextFundingTime`/kayıttan (uydurulmaz).
 *   · BITTI (KARAR 39): canlı fiyatla açılmış VE açıkken kaldıracı değişmiş
 *     pozisyon KAPANINCA (oyuncu ya da tasfiye) sefer biter; IFLAS önce gelir.
 *
 * ATR (yalnız gösterim/uyarı; para hesabına girmez): pilot 1h mum, 14, son
 * 60 mumluk çekimin kapanmış 59'u (`boot`), her kapanan saatte yenilenir.
 * P08-perp: mumlar MARK mumları (uyarı mark mesafesini ölçer; aynı birim).
 * Tanım Wilder (KARAR 34, `atr.ts`); pilotun SMA'sı yalnız vektörde ayrı
 * alan. Açık turda saatlik mum 1m'lerden toplanır (Binance 1h = 1m toplamı;
 * vektörde gerçek mumla ölçüldü); toplanamayan saat varsa ATR donar ve
 * `atr.kesik` söylenir (uydurma mum yok).
 *
 * Birim P1X (1 P1X = 1 cent). Para değerleri pilotun $ hesabından tek tek en
 * yakın cente yuvarlanır (ücret: `dolumUcretiP1x`, terminal yuvarlaması);
 * net = brüt − açılış ücreti − çıkış ücreti (tasfiyede −teminat − açılış
 * ücreti), yani dökümün toplamı ekranda birebir tutar.
 *
 * Sefer: tek pozisyon açıkken ikincisi açılmaz (pilot `if(S.pos)return`).
 * Bakiye en ucuz pozisyonu (en küçük teminat, en düşük kaldıraç + ücreti)
 * artık açamıyorsa sefer IFLAS biter (pilotun açma koşulu `bal ≥ M + fo`
 * hiçbir seçenekle sağlanamaz; eşik sabitlerden türer, yeni sayı yok).
 * Sefer uzunluğu (`hedefTur`) pilotta yok → ders içeriğinin (TS-3); kalıp
 * uydurmaz.
 *
 * UÇ İŞLEYİCİSİ (`p08TurAc` · `p08Karar`): gövde Zod'u + sunucu bağlamı,
 * bellek içi tur motoruna (`BellekTurMotoru`) karşı. İstemci gövdesi YALNIZ
 * `P08IstemciAcisSemasi`/`P08IstemciKararSemasi` ile ayrıştırılır (katı);
 * `baglam` (bakiye, ATR mumları) SUNUCUDA eklenir — TS-1'in DB'li yolu da
 * `p08AcisKarari` ile kurar, istemci gövdesini doğrudan `dogrula`ya vermez.
 *
 * ⚠ SAF: prisma/express/redis yok, `Date.now()` yok (saat enjekte).
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { KLINE_ARALIK_MS } from '../../market/klines.schema'
import { dolardanP1x } from '../../sk-cekirdek/para.rules'
import { wilderAtr } from '../atr'
import {
  TERMINAL_TUR_DURUMLARI,
  TrainHatasi,
  dolumUcretiP1x,
  fundingOlayiMi,
  sayiSabiti,
  type BellekTur,
  type BellekTurMotoru,
  type CanliFiyat,
  type DersSabitleri,
  type FundingOlayi,
  type KalipAdimi,
  type KalipDolumu,
  type TrainKalibi,
  type TurGorunumu,
} from '../kalip.arayuz'
import { KararGovdesiSemasi, TasfiyeSonucSemasi, TurAcGovdesiSemasi, sozlesmeyle } from '../train.schema'

// ─── SABİTLER (pilottan aynen; her biri kaynak izi kodlu) ───────────────────

/**
 * P08 ders sabitleri. Pilot satırları: `FEE=0.001` (:186) · `SYM='BTCUSDT',
 * MMR=0.005, BAL0=1000` (:187) · kaldıraç kaydırıcısı `min="1" max="50"`
 * (:319, :330) · teminat düğmeleri `[50,100,250]` (`liveOrder`) · uyarı
 * `d.atr<1` (`onTick`) · ATR `CK.klines(SYM,'1h',60)` + `CK.atr(…,14)`
 * (`boot`) · kaçan süre `CK.klines(SYM,'1m',…)` (`gapCheck`). Ders JSON'u
 * (TS-3) bu değerleri ve kodları taşır; kalıp yalnız gelen sabitleri okur.
 */
export const P08_SABITLERI: DersSabitleri = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  MMR: { deger: 0.004, kaynakIzi: 'MJDHV22M' }, // DERSLER KARAR 40: ölçülen gerçek (kademe 1); pilot 0.005 vektörde ayrı alan
  BAL0: { deger: 1000, kaynakIzi: 'EKFC0HVF' },
  SYM: { deger: 'BTCUSDT', kaynakIzi: 'EKAEC0EF' },
  KALDIRAC_MIN: { deger: 1, kaynakIzi: 'EKAEC0EF' },
  KALDIRAC_MAX: { deger: 50, kaynakIzi: 'EKAEC0EF' },
  TEMINATLAR: { deger: '50,100,250', kaynakIzi: 'BK69CW0G' },
  UYARI_ATR: { deger: 1, kaynakIzi: 'EKAEC0EF' },
  ATR_N: { deger: 14, kaynakIzi: 'AT5HM347' },
  ATR_ARALIK: { deger: '1h', kaynakIzi: 'EKAEC0EF' },
  ATR_LIMIT: { deger: 60, kaynakIzi: 'EKAEC0EF' },
  MUM_ARALIK: { deger: '1m', kaynakIzi: 'EKAEC0EF' },
}

/** Sonuçta oyuncuya gösterilen kural izleri (ⓘ ikinci dokunuş). */
export const P08_KURAL_IZLERI = {
  ucret: 'UCT88WB1',
  funding: 'FNV27F6M',
  piyasa: 'FK0Z4763',
  tasfiyeCikisUcreti: 'LKQGRXRH',
  tasfiyeFormulu: 'LKP727M5',
  bakimOrani: 'MJDHV22M',
  tasfiyeDolumu: 'EK1N4HZ1',
  atr: 'AT5HM347',
} as const

function metinSabiti(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string') throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return s.deger
}

type Aralik = keyof typeof KLINE_ARALIK_MS
function aralikSabiti(sabitler: DersSabitleri, ad: string): Aralik {
  const a = metinSabiti(sabitler, ad)
  if (!(a in KLINE_ARALIK_MS)) throw new RangeError(`train: geçersiz mum aralığı ${ad}=${a}`)
  return a as Aralik
}

/** Teminat seçenekleri ($, artan). */
export function teminatSecenekleri(sabitler: DersSabitleri): number[] {
  const l = metinSabiti(sabitler, 'TEMINATLAR').split(',').map((x) => Number(x.trim()))
  if (l.length === 0 || l.some((x) => !Number.isFinite(x) || x <= 0)) throw new RangeError('train: TEMINATLAR bozuk')
  return [...l].sort((a, b) => a - b)
}

/** Sefer başlangıç bakiyesi (BAL0 → P1X). */
export function p08BaslangicP1x(sabitler: DersSabitleri): number {
  return dolardanP1x(sayiSabiti(sabitler, 'BAL0'))
}

/** En ucuz pozisyonun maliyeti: en küçük teminat + en düşük kaldıraçtaki açılış ücreti. Altında sefer IFLAS. */
export function enUcuzAcmaP1x(sabitler: DersSabitleri): number {
  const m = teminatSecenekleri(sabitler)[0]!
  return dolardanP1x(m) + dolardanP1x(m * sayiSabiti(sabitler, 'KALDIRAC_MIN') * sayiSabiti(sabitler, 'FEE'))
}

// ─── HESAP (pilot fonksiyonları birebir) ────────────────────────────────────

export type P08Yon = 'long' | 'short'

/** pilot `liqOf`. */
export function tasfiyeFiyati(yon: P08Yon, giris: number, kaldirac: number, mmr: number): number {
  if (yon === 'long') {
    const p = (giris * (1 - 1 / kaldirac)) / (1 - mmr)
    return p > 0 ? p : 0
  }
  return (giris * (1 + 1 / kaldirac)) / (1 + mmr)
}

/**
 * Aynı izole formül, teminat açık (funding teminattan düştüğünde; teminat =
 * N/L iken `tasfiyeFiyati` ile aynı): LONG (Q·E − M) / (Q·(1 − m)), SHORT
 * (Q·E + M) / (Q·(1 + m)). Kaynak `LKP727M5`.
 */
export function tasfiyeFiyatiTeminatla(yon: P08Yon, giris: number, adet: number, teminat: number, mmr: number): number {
  if (yon === 'long') {
    const p = (adet * giris - teminat) / (adet * (1 - mmr))
    return p > 0 ? p : 0
  }
  return (adet * giris + teminat) / (adet * (1 + mmr))
}

export interface Mesafe {
  abs: number
  pct: number
  atr: number | null
}

/** pilot `distOf`: çizgiye uzaklık ($ · % · ATR). */
export function mesafe(yon: P08Yon, fiyat: number, tasfiye: number, atr: number | null): Mesafe {
  const d = yon === 'long' ? fiyat - tasfiye : tasfiye - fiyat
  return { abs: d, pct: (d / fiyat) * 100, atr: atr ? d / atr : null }
}

/** pilot `pnlOf` ($; |v| < 0,005 → 0). */
export function brutKz(yon: P08Yon, giris: number, adet: number, cikis: number): number {
  const v = yon === 'long' ? adet * (cikis - giris) : adet * (giris - cikis)
  return Math.abs(v) < 0.005 ? 0 : v
}

/** pilot `beOf` (gösterim; kaldıraçtan bağımsız). */
export function basaBas(yon: P08Yon, giris: number, fee: number, atr: number | null): { fiyat: number; hareket: number; yuzde: number; atr: number | null } {
  const x = yon === 'long' ? (giris * (1 + fee)) / (1 - fee) : (giris * (1 - fee)) / (1 + fee)
  const d = Math.abs(x - giris)
  return { fiyat: x, hareket: d, yuzde: (d / giris) * 100, atr: atr ? d / atr : null }
}

/** İşaretli $ → P1X, simetrik en yakın cent (−0 yok). */
export function isaretliP1x(usd: number): number {
  const v = usd < 0 ? -dolardanP1x(-usd) : dolardanP1x(usd)
  return v === 0 ? 0 : v
}

/** Fiyat çizgiye değdi mi (LONG ≤, SHORT ≥; çizgi 0 ise asla). */
export function cizgiyeDegdi(yon: P08Yon, tasfiye: number, enKotu: number): boolean {
  if (yon === 'long') return tasfiye > 0 && enKotu <= tasfiye
  return enKotu >= tasfiye
}

// ─── KARAR GÖVDELERİ ────────────────────────────────────────────────────────

/** Mum satırı `[openTime, open, high, low, close, closeTime]` (Binance sırası; hacim gerekmez). */
const MumSatiriSemasi = z.tuple([z.number().int(), z.number(), z.number(), z.number(), z.number(), z.number().int()])
export type MumSatiri = z.infer<typeof MumSatiriSemasi>

/** İstemcinin gönderdiği açılış kararı (POST /sefer/:id/tur › karar). Katı: `baglam` istemciden gelemez. */
export const P08IstemciAcisSemasi = z
  .object({ yon: z.enum(['long', 'short']), kaldirac: z.number().int(), teminat: z.number() })
  .strict()

/** Sunucunun eklediği karar anı bağlamı (kararJson'da denetim izi olarak kalır). */
export const P08BaglamSemasi = z
  .object({
    /** Seferin karar anındaki bakiyesi (açık pozisyon yokken). */
    bakiyeP1x: z.number().int().nonnegative(),
    /** Kapanmış saatlik mumlar (eskiden yeniye, ardışık; en çok ATR_LIMIT − 1). */
    atrMumlari: z.array(MumSatiriSemasi),
    /** Oluşan saatin karar anındaki hâli (Binance 1h çekiminin son satırı); yoksa null. */
    saatMumu: MumSatiriSemasi.nullable(),
  })
  .strict()

const P08AcisKarariSemasi = P08IstemciAcisSemasi.extend({ baglam: P08BaglamSemasi }).strict()
export type P08AcisKarari = z.infer<typeof P08AcisKarariSemasi>

/** Açık tur içindeki karar (POST /tur/:id/karar › karar). */
export const P08IstemciKararSemasi = z.discriminatedUnion('islem', [
  z.object({ islem: z.literal('kapat') }).strict(),
  z.object({ islem: z.literal('kaldirac'), kaldirac: z.number().int() }).strict(),
])
export type P08TurIciKarar = z.infer<typeof P08IstemciKararSemasi>

function gecersiz(mesaj: string, ayrinti?: Record<string, unknown>): TrainHatasi {
  return new TrainHatasi('INVALID_DECISION', mesaj, ayrinti)
}

function kaldiracAraligi(sabitler: DersSabitleri, l: number): void {
  const min = sayiSabiti(sabitler, 'KALDIRAC_MIN')
  const max = sayiSabiti(sabitler, 'KALDIRAC_MAX')
  if (!Number.isInteger(l) || l < min || l > max) throw gecersiz(`Leverage must be ${min}–${max}`, { kaldirac: l })
}

// ─── DURUM ──────────────────────────────────────────────────────────────────

export interface KaldiracDegisimi {
  zamanMs: number
  onceki: number
  sonraki: number
  /** Bakiye yetmediği için istenenden yükseğe kısıldı mı (pilot not satırı). */
  kisildi: boolean
  istenen: number
  teminatOnce: number
  teminatSonra: number
  tasfiyeOnce: number
  tasfiyeSonra: number
  mesafeOnce: Mesafe
  mesafeSonra: Mesafe
}

/** Oluşan saat (1m toplamı). `tam` = saatin ilk dakikasından ya da açılıştaki 1h çekiminden başladı. */
interface SaatToplami {
  openTime: number
  open: number
  high: number
  low: number
  close: number
  tam: boolean
}

/** Defterdeki funding satırı (dolum değil; ücret yok). */
export interface FundingSatiri {
  anMs: number
  kayitMs: number
  oran: number
  markPrice: number
  /** Oyuncuya etkisi (P1X; + aldı, − ödedi). */
  tutarP1x: number
  /** Ödemenin teminattan düşen kısmı (bakiye yetmediyse; ≥ 0). */
  teminattanP1x: number
  kaynak: string
}

export interface P08Durum {
  yon: P08Yon
  giris: number
  /** Açılış dolumunun kaynağı (`perp-son-islem:<a>`); BITTI koşulunun "canlı fiyatla açıldı" izi. */
  acilisKaynagi: string
  /** Açılış anındaki mark price. */
  markAcilis: number
  /** Sıradaki funding anı (borsanın ilanı / kayıt). */
  sonrakiFundingMs: number
  /** Funding toplamı (P1X; + aldı, − ödedi). */
  fundingNetP1x: number
  fundingTeminattanP1x: number
  fundingSatirlari: FundingSatiri[]
  adet: number
  kaldirac: number
  /** $ (kaldıraç değişince N/L, kesirli olabilir — pilot gibi). */
  teminat: number
  buyukluk: number
  acilisUcretiP1x: number
  tasfiye: number
  acilisMs: number
  seferBakiyeP1x: number
  atrAcilis: number
  atr: number
  /** ATR'nin dayandığı son kapanmış saatlik mumun açılışı. */
  atrMumMs: number
  atrKesik: boolean
  /** Açılıştan sonra 1m'den toplanmış kapanmış saatler (ATR penceresine eklenir). */
  yeniSaatler: MumSatiri[]
  saat: SaatToplami | null
  acilisMesafesi: Mesafe
  enYakinAtr: number | null
  uyarildi: boolean
  erken: boolean
  kaldiracDegisimleri: KaldiracDegisimi[]
}

const SAAT_MS = KLINE_ARALIK_MS['1h']

function satirdanMum(s: MumSatiri): Mum {
  return { openTime: s[0], open: s[1], high: s[2], low: s[3], close: s[4], volume: 0, closeTime: s[5] }
}

/** ATR penceresi: açılıştaki kapanmış saatler + sonradan toplananlar, son (ATR_LIMIT − 1). */
function atrPenceresi(sabitler: DersSabitleri, karar: P08AcisKarari, d: P08Durum): Mum[] {
  const n = sayiSabiti(sabitler, 'ATR_LIMIT') - 1
  return [...karar.baglam.atrMumlari, ...d.yeniSaatler].slice(-n).map(satirdanMum)
}

/** Saat kapandı: pencereye ekle, ATR'yi `atr.ts`ten yeniden hesapla; ardışık değilse ATR donar (kesik). */
function saatiKapat(sabitler: DersSabitleri, karar: P08AcisKarari, d: P08Durum): void {
  const s = d.saat!
  d.saat = null
  if (d.atrKesik) return
  if (!s.tam) {
    d.atrKesik = true
    return
  }
  const satir: MumSatiri = [s.openTime, s.open, s.high, s.low, s.close, s.openTime + SAAT_MS - 1]
  const sonraki = [...d.yeniSaatler, satir].slice(-(sayiSabiti(sabitler, 'ATR_LIMIT') - 1))
  try {
    const atr = wilderAtr(atrPenceresi(sabitler, karar, { ...d, yeniSaatler: sonraki }), sayiSabiti(sabitler, 'ATR_N'))
    if (atr === null) throw new RangeError('atr: pencere kısa')
    d.yeniSaatler = sonraki
    d.atr = atr
    d.atrMumMs = s.openTime
  } catch {
    d.atrKesik = true
  }
}

/** 1m mumu oluşan saate kat; saat değiştiyse öncekini kapat; son dakikaysa saati kapat. */
function saateKat(sabitler: DersSabitleri, karar: P08AcisKarari, d: P08Durum, m: Mum): void {
  const saatAcilis = Math.floor(m.openTime / SAAT_MS) * SAAT_MS
  if (d.saat && d.saat.openTime !== saatAcilis) saatiKapat(sabitler, karar, d)
  if (!d.saat) {
    d.saat = { openTime: saatAcilis, open: m.open, high: m.high, low: m.low, close: m.close, tam: m.openTime === saatAcilis }
  } else {
    d.saat.high = Math.max(d.saat.high, m.high)
    d.saat.low = Math.min(d.saat.low, m.low)
    d.saat.close = m.close
  }
  if (m.closeTime === saatAcilis + SAAT_MS - 1) saatiKapat(sabitler, karar, d)
}

// ─── SONUÇ ──────────────────────────────────────────────────────────────────

function kapanisAdimi(
  sabitler: DersSabitleri,
  karar: P08AcisKarari,
  d: P08Durum,
  g: { tasfiye: boolean; cikis: number; zamanMs: number; kaynak: string },
): KalipAdimi<P08Durum> {
  const fee = sayiSabiti(sabitler, 'FEE')
  const cikisUcretiP1x = dolumUcretiP1x(g.cikis, d.adet, fee)
  const brutP1x = isaretliP1x(brutKz(d.yon, d.giris, d.adet, g.cikis))
  const teminatP1x = dolardanP1x(Math.max(0, d.teminat))
  // Funding (KARAR 41) dolum değil: ayrı satır, net'e girer (+ aldı, − ödedi). Teminattan düşen kısım
  // teminatı zaten küçülttü (tasfiyede kaybedilen teminat o kadar az) — toplam akış: FNV27F6M.
  const netP1x = (g.tasfiye ? -teminatP1x : brutP1x - cikisUcretiP1x) - d.acilisUcretiP1x + d.fundingNetP1x
  const kalanBakiyeP1x = d.seferBakiyeP1x + netP1x
  const dolum: KalipDolumu = {
    zamanMs: g.zamanMs, fiyat: g.cikis, adet: d.adet, yon: d.yon === 'long' ? 'SELL' : 'BUY', ucretP1x: cikisUcretiP1x, kaynak: g.kaynak,
  }
  const son: P08Durum = { ...d, enYakinAtr: g.tasfiye ? 0 : d.enYakinAtr, erken: d.erken || (!g.tasfiye && d.uyarildi) }
  const sonuc = {
    kapanis: g.tasfiye ? 'tasfiye' : 'oyuncu',
    yon: d.yon, kaldirac: d.kaldirac, teminatP1x, buyuklukP1x: dolardanP1x(d.buyukluk),
    giris: d.giris, cikis: g.cikis, tasfiyeFiyati: d.tasfiye,
    brutP1x, acilisUcretiP1x: d.acilisUcretiP1x, cikisUcretiP1x, ucretP1x: d.acilisUcretiP1x + cikisUcretiP1x, netP1x,
    funding: { netP1x: d.fundingNetP1x, teminattanP1x: d.fundingTeminattanP1x, satirlar: d.fundingSatirlari },
    piyasa: 'usdm-perp', acilisKaynagi: d.acilisKaynagi, cikisKaynagi: g.kaynak, markAcilis: d.markAcilis,
    /** Tasfiyede teminatın borsada kalan bakım payı (= teminat + brüt − çıkış ücreti); kapanışta 0. */
    kalanBakimP1x: g.tasfiye ? teminatP1x + brutP1x - cikisUcretiP1x : 0,
    /** Bakiyeye dönen (kapanış: teminat + brüt − çıkış ücreti; tasfiye: 0). */
    geriOdemeP1x: g.tasfiye ? 0 : teminatP1x + brutP1x - cikisUcretiP1x,
    kalanBakiyeP1x,
    basaBas: basaBas(d.yon, d.giris, fee, d.atrAcilis),
    acilisMesafesi: d.acilisMesafesi, enYakinAtr: son.enYakinAtr, uyarildi: d.uyarildi, erken: son.erken,
    kaldiracDegisti: d.kaldiracDegisimleri.some((k) => k.onceki !== k.sonraki),
    atr: { acilis: d.atrAcilis, son: d.atr, mumMs: d.atrMumMs, aralik: metinSabiti(sabitler, 'ATR_ARALIK'), n: sayiSabiti(sabitler, 'ATR_N'), tanim: 'wilder', kesik: d.atrKesik },
    sureMs: g.zamanMs - d.acilisMs,
    kaynakIzleri: P08_KURAL_IZLERI,
  }
  // Sefer sonu: IFLAS (bakiye en ucuz açılışın altında) önce; değilse BITTI (KARAR 39) = canlı fiyatla
  // açılmış ∧ açıkken kaldıracı değişmiş pozisyon kapandı (oyuncu ya da tasfiye).
  const seferSonu = kalanBakiyeP1x < enUcuzAcmaP1x(sabitler) ? 'IFLAS' as const : ogrenildiMi(d) ? 'BITTI' as const : undefined
  return { durum: 'KAPANDI', dolumlar: [dolum], durumVerisi: son, netP1x, sonuc: sozlesmeyle(TasfiyeSonucSemasi, { ...sonuc, seferSonu: seferSonu ?? null }), ...(seferSonu ? { seferSonu } : {}) }
}

/** Açılış canlı (perp son işlem) bir dolumdan mı? (mum/yedek kaynaklı açılış BITTI saymaz.) */
export const canliAcilisMi = (kaynak: string): boolean => /^perp-son-islem:\d+$/.test(kaynak)

/** KARAR 39 BITTI izi (pilotun ÖĞRENİLDİ koşulunun sunucuda ölçülen iki parçası). */
export function ogrenildiMi(d: Pick<P08Durum, 'acilisKaynagi' | 'kaldiracDegisimleri'>): boolean {
  return canliAcilisMi(d.acilisKaynagi) && d.kaldiracDegisimleri.some((k) => k.onceki !== k.sonraki)
}

/** Kullanılabilir bakiye (P1X): sefer bakiyesi − kilitli teminat − açılış ücreti ± funding (FNV27F6M). */
function serbestP1x(d: P08Durum): number {
  return d.seferBakiyeP1x - d.acilisUcretiP1x + d.fundingNetP1x - dolardanP1x(d.teminat)
}

/**
 * Funding anı (KARAR 41 · FNV27F6M): tutar = adet × kayıttaki markPrice × oran
 * ($; > 0 LONG öder SHORT alır). Ödeme önce kullanılabilir bakiyeden; yetmezse
 * kalanı TEMİNATTAN → çizgi `tasfiyeFiyatiTeminatla` ile kayar; kayan çizgi
 * o anın markını geçmişse borsa tasfiye eder. Alınan funding bakiyeye gider
 * (teminata değil). Dolum değil: ücret yok. Olay yolundan sapma (beklenmeyen
 * an) kalıp kusurudur — sessiz geçilmez.
 */
function fundingUygula(sabitler: DersSabitleri, karar: P08AcisKarari, d: P08Durum, o: FundingOlayi): KalipAdimi<P08Durum> | null {
  if (o.anMs !== d.sonrakiFundingMs || o.anMs < d.acilisMs) {
    throw new RangeError(`train: P08 funding anı ${o.anMs} beklenen ${d.sonrakiFundingMs} değil`)
  }
  const tutar = d.adet * o.markPrice * o.oran
  const etkiP1x = isaretliP1x(d.yon === 'long' ? -tutar : tutar)
  const teminattanP1x = etkiP1x < 0 ? Math.max(0, -etkiP1x - Math.max(0, serbestP1x(d))) : 0
  d.fundingNetP1x += etkiP1x
  d.fundingSatirlari.push({ anMs: o.anMs, kayitMs: o.kayitMs, oran: o.oran, markPrice: o.markPrice, tutarP1x: etkiP1x, teminattanP1x, kaynak: o.kaynak })
  d.sonrakiFundingMs = o.sonrakiFundingMs
  if (teminattanP1x === 0) return null
  d.fundingTeminattanP1x += teminattanP1x
  d.teminat -= teminattanP1x / 100
  d.tasfiye = tasfiyeFiyatiTeminatla(d.yon, d.giris, d.adet, Math.max(0, d.teminat), sayiSabiti(sabitler, 'MMR'))
  if (d.teminat <= 0 || cizgiyeDegdi(d.yon, d.tasfiye, o.markPrice)) {
    return kapanisAdimi(sabitler, karar, d, { tasfiye: true, cikis: d.tasfiye, zamanMs: o.anMs, kaynak: o.kaynak })
  }
  return null
}

/** Mark mesafesi uyarı izine (pilot `onTick`): en yakın ATR + < UYARI_ATR uyarısı. */
function uyariIzi(sabitler: DersSabitleri, d: P08Durum, enKotu: number): void {
  const ms = mesafe(d.yon, enKotu, d.tasfiye, d.atr)
  if (ms.atr === null) return
  d.enYakinAtr = d.enYakinAtr === null ? ms.atr : Math.min(d.enYakinAtr, ms.atr)
  if (ms.atr < sayiSabiti(sabitler, 'UYARI_ATR')) d.uyarildi = true
}

/** P08 canlı fiyatı perp'tir (KARAR 40): son işlem + mark. Değilse OFFLINE (spot fiyat P08'e giremez). */
function perpCanli(canli: CanliFiyat | null): CanliFiyat & { kaynak: string; mark: NonNullable<CanliFiyat['mark']> } {
  if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { neden: 'CANLI_BAYAT' })
  if (!canli.kaynak || !canliAcilisMi(canli.kaynak) || !canli.mark || !(canli.mark.fiyat > 0)) {
    throw new TrainHatasi('MARKET_OFFLINE', 'Perpetual last trade and mark price are required', { neden: 'PERP_EKSIK', kaynak: canli.kaynak ?? null })
  }
  return canli as CanliFiyat & { kaynak: string; mark: NonNullable<CanliFiyat['mark']> }
}

/**
 * pilot `changeLev` (saf; karar ve S-P08 önizlemesi AYNI fonksiyon): büyüklük sabit, M' = N/L'; ek teminat
 * kullanılabilir bakiyeden, yetmezse L' = ⌈N / (M + serbest)⌉ (kısılır). `red` = yeni çizgi şimdiki mark'ı geçiyor
 * ("seni hemen tasfiye eder"); mark bilinmiyorsa null. Ek teminat > 0 bakiyeden çekilir, < 0 bakiyeye döner.
 */
export function kaldiracDegisimiHesapla(
  sabitler: DersSabitleri,
  d: Pick<P08Durum, 'yon' | 'giris' | 'buyukluk' | 'teminat' | 'kaldirac' | 'tasfiye' | 'atr' | 'seferBakiyeP1x' | 'acilisUcretiP1x' | 'fundingNetP1x'>,
  istenen: number,
  markFiyat: number | null,
): { kaldirac: number; teminat: number; kisildi: boolean; tasfiye: number; ekTeminat: number; red: boolean | null; mesafe: Mesafe | null } {
  kaldiracAraligi(sabitler, istenen)
  const serbest = serbestP1x(d as P08Durum) / 100
  let L = istenen
  let M = d.buyukluk / L
  let kisildi = false
  if (M - d.teminat > serbest) {
    L = Math.ceil(d.buyukluk / (d.teminat + serbest))
    M = d.buyukluk / L
    kisildi = true
  }
  const yeni = tasfiyeFiyati(d.yon, d.giris, L, sayiSabiti(sabitler, 'MMR'))
  return {
    kaldirac: L, teminat: M, kisildi, tasfiye: yeni, ekTeminat: M - d.teminat,
    red: markFiyat === null ? null : cizgiyeDegdi(d.yon, yeni, markFiyat),
    mesafe: markFiyat === null ? null : mesafe(d.yon, markFiyat, yeni, d.atr),
  }
}

// ─── KALIP ──────────────────────────────────────────────────────────────────

export const tasfiyeKalibi: TrainKalibi<P08AcisKarari, P08Durum> = {
  id: 'tasfiye',
  canliFiyatGerekir: true,

  dogrula(sabitler, karar) {
    const k = P08AcisKarariSemasi.safeParse(karar)
    if (!k.success) throw gecersiz('Invalid position decision', { sorunlar: k.error.issues.map((i) => i.path.join('.')) })
    kaldiracAraligi(sabitler, k.data.kaldirac)
    if (!teminatSecenekleri(sabitler).includes(k.data.teminat)) throw gecersiz('Margin must be one of the offered amounts', { teminat: k.data.teminat })
    return k.data
  },

  ac(sabitler, karar, canli) {
    const c = perpCanli(canli)
    const sym = metinSabiti(sabitler, 'SYM')
    if (c.sembol !== sym) throw new RangeError(`train: P08 canlı fiyat sembolü ${c.sembol} ≠ ${sym}`)
    const fee = sayiSabiti(sabitler, 'FEE')
    let atr: number | null
    try {
      atr = wilderAtr(karar.baglam.atrMumlari.map(satirdanMum), sayiSabiti(sabitler, 'ATR_N'))
    } catch {
      atr = null
    }
    // pilot `openPos`: canlı fiyat ve ATR yoksa açılmaz.
    if (atr === null) throw new TrainHatasi('MARKET_OFFLINE', 'Volatility (ATR) is unavailable', { neden: 'ATR_YOK' })
    const E = c.fiyat
    const { yon, kaldirac: L, teminat: M } = karar
    const N = M * L
    const adet = N / E
    const acilisUcretiP1x = dolumUcretiP1x(E, adet, fee)
    if (karar.baglam.bakiyeP1x < dolardanP1x(M) + acilisUcretiP1x) {
      throw gecersiz('Not enough VIRTUAL $ for this margin and fee', { bakiyeP1x: karar.baglam.bakiyeP1x })
    }
    const tasfiye = tasfiyeFiyati(yon, E, L, sayiSabiti(sabitler, 'MMR'))
    // Tetik mark'tır: mark daha şimdiden çizginin ötesindeyse pozisyon açılır açılmaz tasfiye olurdu → RED (kaldıraç değişimiyle aynı kural).
    if (cizgiyeDegdi(yon, tasfiye, c.mark.fiyat)) throw gecersiz('That leverage would liquidate you now', { kaldirac: L, tasfiyeFiyati: tasfiye })
    const acilisMesafesi = mesafe(yon, c.mark.fiyat, tasfiye, atr)
    if (!(c.mark.sonrakiFundingMs > c.zamanMs)) throw new TrainHatasi('MARKET_OFFLINE', 'Next funding time is unavailable', { neden: 'FUNDING_ANI_YOK' })
    const sonKapanmis = karar.baglam.atrMumlari[karar.baglam.atrMumlari.length - 1]!
    const sm = karar.baglam.saatMumu
    // Oluşan saatin açılıştaki hâli: yalnız son kapanmış saatin ardılıysa ve açılış anını kapsıyorsa (yoksa o saat toplanamaz).
    const saat: SaatToplami | null =
      sm && sm[0] === sonKapanmis[5] + 1 && sm[0] <= c.zamanMs && c.zamanMs <= sm[5]
        ? { openTime: sm[0], open: sm[1], high: sm[2], low: sm[3], close: sm[4], tam: true }
        : null
    const durumVerisi: P08Durum = {
      yon, giris: E, acilisKaynagi: c.kaynak, markAcilis: c.mark.fiyat, sonrakiFundingMs: c.mark.sonrakiFundingMs,
      fundingNetP1x: 0, fundingTeminattanP1x: 0, fundingSatirlari: [],
      adet, kaldirac: L, teminat: M, buyukluk: N, acilisUcretiP1x, tasfiye, acilisMs: c.zamanMs,
      seferBakiyeP1x: karar.baglam.bakiyeP1x, atrAcilis: atr, atr, atrMumMs: sonKapanmis[0], atrKesik: false,
      yeniSaatler: [], saat, acilisMesafesi, enYakinAtr: acilisMesafesi.atr,
      uyarildi: acilisMesafesi.atr !== null && acilisMesafesi.atr < sayiSabiti(sabitler, 'UYARI_ATR'),
      erken: false, kaldiracDegisimleri: [],
    }
    return {
      durum: 'ACIK', sembol: sym, aralik: aralikSabiti(sabitler, 'MUM_ARALIK'), durumVerisi,
      dolumlar: [{ zamanMs: c.zamanMs, fiyat: E, adet, yon: yon === 'long' ? 'BUY' : 'SELL', ucretP1x: acilisUcretiP1x, kaynak: c.kaynak }],
    }
  },

  ilerlet(sabitler, tur, mumlar) {
    const d: P08Durum = structuredClone(tur.durumVerisi)
    const aralik = aralikSabiti(sabitler, 'MUM_ARALIK')
    for (const m of mumlar) {
      if (fundingOlayiMi(m)) {
        const adim = fundingUygula(sabitler, tur.karar, d, m)
        if (adim) return adim
        continue
      }
      // pilot `gapCheck`: açılıştan önce kapanmış mum atlanır (yalnız saat toplamına girer). Mum = 1m MARK mumu.
      if (m.closeTime >= d.acilisMs) {
        const enKotu = d.yon === 'long' ? m.low : m.high
        if (cizgiyeDegdi(d.yon, d.tasfiye, enKotu)) {
          return kapanisAdimi(sabitler, tur.karar, d, {
            tasfiye: true, cikis: d.tasfiye, zamanMs: Math.max(m.openTime, d.acilisMs), kaynak: `mark-${aralik}:${m.openTime}`,
          })
        }
        uyariIzi(sabitler, d, enKotu)
      }
      // ATR saatlik mumla yenilenir: bu dakikaya kadar eski ATR (pilot: 1h mum kapanınca).
      saateKat(sabitler, tur.karar, d, m)
    }
    return { durum: 'ACIK', dolumlar: [], durumVerisi: d }
  },

  kararVer(sabitler, tur, karar, canli, simdiMs) {
    const k = P08IstemciKararSemasi.safeParse(karar)
    if (!k.success) throw gecersiz('Invalid decision', { sorunlar: k.error.issues.map((i) => i.path.join('.')) })
    const c = perpCanli(canli)
    const d: P08Durum = structuredClone(tur.durumVerisi)
    // Funding anı geçti ama olay işlenmediyse karar verilmez (pozisyon o anda açıktı; kayıt beklenir — KARAR 33).
    if (d.sonrakiFundingMs <= c.zamanMs) throw new TrainHatasi('MARKET_OFFLINE', 'Funding record is pending', { neden: 'FUNDING_BEKLIYOR', fundingMs: d.sonrakiFundingMs })
    const mark = c.mark
    // pilot `onTick` → mark: işlenmemiş dakikalarda ya da şimdi mark çizgiyi geçtiyse borsa önce kapatır — oyuncunun kararı gelmez.
    const ar = mark.aralik
    if (ar && ar.mumlar.length > 0) {
      const enKotu = d.yon === 'long' ? ar.low : ar.high
      if (cizgiyeDegdi(d.yon, d.tasfiye, enKotu)) {
        return kapanisAdimi(sabitler, tur.karar, d, {
          tasfiye: true, cikis: d.tasfiye, zamanMs: Math.max(ar.basMs, d.acilisMs), kaynak: `mark-1m:${ar.mumlar.join(',')}`,
        })
      }
      uyariIzi(sabitler, d, enKotu)
    }
    if (cizgiyeDegdi(d.yon, d.tasfiye, mark.fiyat)) {
      return kapanisAdimi(sabitler, tur.karar, d, { tasfiye: true, cikis: d.tasfiye, zamanMs: mark.zamanMs, kaynak: 'mark-canli' })
    }
    uyariIzi(sabitler, d, mark.fiyat)
    if (k.data.islem === 'kapat') {
      return kapanisAdimi(sabitler, tur.karar, d, { tasfiye: false, cikis: c.fiyat, zamanMs: c.zamanMs, kaynak: c.kaynak })
    }
    // pilot `changeLev` (S-P08: önizlemeyle aynı saf fonksiyon)
    const istenen = k.data.kaldirac
    kaldiracAraligi(sabitler, istenen)
    if (istenen === d.kaldirac) return { durum: 'ACIK', dolumlar: [], durumVerisi: d }
    const h = kaldiracDegisimiHesapla(sabitler, d, istenen, mark.fiyat)
    const { kaldirac: L, teminat: M, kisildi, tasfiye: yeniTasfiye } = h
    if (h.red) {
      throw gecersiz('That leverage would liquidate you now', { kaldirac: L, tasfiyeFiyati: yeniTasfiye })
    }
    if (L === d.kaldirac) return { durum: 'ACIK', dolumlar: [], durumVerisi: d }
    d.kaldiracDegisimleri.push({
      zamanMs: simdiMs, onceki: d.kaldirac, sonraki: L, kisildi, istenen,
      teminatOnce: d.teminat, teminatSonra: M, tasfiyeOnce: d.tasfiye, tasfiyeSonra: yeniTasfiye,
      mesafeOnce: mesafe(d.yon, mark.fiyat, d.tasfiye, d.atr), mesafeSonra: mesafe(d.yon, mark.fiyat, yeniTasfiye, d.atr),
    })
    if (d.uyarildi && L < d.kaldirac) d.erken = true
    d.teminat = M
    d.kaldirac = L
    d.tasfiye = yeniTasfiye
    return { durum: 'ACIK', dolumlar: [], durumVerisi: d }
  },
}

// ─── UÇ İŞLEYİCİSİ (bellek içi tur motoruna karşı) ─────────────────────────

/**
 * Sunucu bağlamı: sefer bakiyesi + Binance 1h çekimi (pilot `boot` gibi en çok
 * ATR_LIMIT satır; son satır oluşan saat). Kapanmamış mum ATR'ye girmez.
 */
export function p08Baglami(sabitler: DersSabitleri, bakiyeP1x: number, saatlikMumlar: readonly Mum[], simdiMs: number): P08AcisKarari['baglam'] {
  const sirali = [...saatlikMumlar].sort((a, b) => a.openTime - b.openTime)
  const kapanmis = sirali.filter((m) => m.closeTime < simdiMs).slice(-(sayiSabiti(sabitler, 'ATR_LIMIT') - 1))
  const olusan = sirali.find((m) => m.openTime <= simdiMs && simdiMs <= m.closeTime) ?? null
  const satir = (m: Mum): MumSatiri => [m.openTime, m.open, m.high, m.low, m.close, m.closeTime]
  return { bakiyeP1x, atrMumlari: kapanmis.map(satir), saatMumu: olusan ? satir(olusan) : null }
}

/** İstemci gövdesi + sunucu bağlamı → kalıbın açılış kararı (TS-1'in DB'li yolu da bunu kullanır). */
export function p08AcisKarari(istemciKarari: unknown, baglam: P08AcisKarari['baglam']): P08AcisKarari {
  const k = P08IstemciAcisSemasi.safeParse(istemciKarari)
  if (!k.success) throw gecersiz('Invalid position decision', { sorunlar: k.error.issues.map((i) => i.path.join('.')) })
  return { ...k.data, baglam }
}

/** POST /sefer/:id/tur (kalip = tasfiye). Aynı idemKey ilk turu döner; açık pozisyon varken ikincisi açılmaz. */
export function p08TurAc(
  motor: BellekTurMotoru,
  g: { seferId: string; govde: unknown; canli: CanliFiyat | null; saatlikMumlar: readonly Mum[]; simdiMs: number; idemKey: string },
): BellekTur {
  const zarf = TurAcGovdesiSemasi.safeParse(g.govde)
  if (!zarf.success || zarf.data.kalip !== 'tasfiye') throw gecersiz('Invalid round body')
  const sefer = motor.seferler.get(g.seferId)
  if (!sefer) throw new RangeError(`train: sefer yok: ${g.seferId}`)
  for (const t of motor.turlar.values()) {
    if (t.idemKey === g.idemKey) return t
  }
  for (const t of motor.turlar.values()) {
    if (t.seferId === sefer.id && !TERMINAL_TUR_DURUMLARI.has(t.durum)) throw gecersiz('A position is already open', { acikTurId: t.id })
  }
  const karar = p08AcisKarari(zarf.data.karar, p08Baglami(sefer.sabitler, sefer.bakiyeP1x, g.saatlikMumlar, g.simdiMs))
  return motor.turAc({ seferId: sefer.id, kalip: 'tasfiye', karar, canli: g.canli, idemKey: g.idemKey, oyuncuKarari: true })
}

/**
 * POST /tur/:id/karar (kapat · kaldıraç). Önce kapanmış 1m mumlar işlenir:
 * oyuncu yokken çizgiye değildiyse tur zaten tasfiye olmuştur → ROUND_CLOSED.
 */
export function p08Karar(
  motor: BellekTurMotoru,
  g: { turId: string; govde: unknown; canli: CanliFiyat | null; dakikaMumlari: readonly Mum[] },
): BellekTur {
  const zarf = KararGovdesiSemasi.safeParse(g.govde)
  if (!zarf.success) throw gecersiz('Invalid decision body')
  const tur = motor.turlar.get(g.turId)
  if (!tur) throw new RangeError(`train: tur yok: ${g.turId}`)
  if (tur.kalip !== 'tasfiye') throw gecersiz('Not a liquidation round')
  motor.mumlariIsle(tur.id, g.dakikaMumlari, 'SUNUCU')
  return motor.kararVer(tur.id, zarf.data.karar, g.canli)
}

/** Görünüm tipi (test ve TS-1 için). */
export type P08TurGorunumu = TurGorunumu<P08AcisKarari, P08Durum>
