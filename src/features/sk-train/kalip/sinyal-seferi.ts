/**
 * TRAIN · KALIP `sinyal-seferi` — P02 "Pozisyon boyutu seferi" (TS-2b, 2026-10-02).
 * TRAIN-MIMARI-NOTU §3.2 · §3.3 · §3.6 · §3.11 · DERSLER KARAR 3 · 6 · 10 · 12 · 14 · 34.
 *
 * Kaynak: `icerik/pilotlar/P02-T022-pozisyon-boyutu.html` (salt okunur). Kural
 * ve hesap fonksiyonları BİREBİR port edildi; her sabit kaynak izi kodu taşır
 * (`P02_SABITLERI`). Tek tanım düzeltmesi KARAR 34: ATR = Wilder ATR(14)
 * (`atr.ts`); pilotun SMA14'ü vektörde ayrı alan, kural değişmez.
 *
 * DERS (oyuncunun gördüğü): tek yazılı kural (20 mum kırılımı, 15m), 30 işlem,
 * günde en çok 5; oyuncu YALNIZ ne kadar koyacağını (% risk) seçer. Stop 1×ATR,
 * hedef 1,5×ATR, 2 saat (8 mum) süre çıkışı; her dolumda %0,1 ücret; bakiye
 * başlangıcın yarısının altına inerse sefer biter (iflas).
 *
 * OYUNCU YOKKEN (§3.6 satırı · KARAR 12/14): sunucu kapanan 15m mumda kuralı
 * uygular → global `SkTrainSinyal`; uygun her oyuncuya bir BEKLIYOR "teklif"
 * turu açılır (`oyuncuKarari = false`). İşlem KENDİLİĞİNDEN AÇILMAZ: oyuncu
 * pencere içinde % seçip girer (`kararVer` → ACIK, canlı fiyattan); pencere
 * dolarsa tur `KACIRILDI_GECERLI` (görülmedi: uyku/çevrimdışı — hataya
 * sayılmaz) ya da `KACIRILDI_HATA` (pencere içinde görüldü — karnede sayılır).
 * Pencere = bir sonraki 15m kapanışı; ≥ 5 ölçülen girişten sonra oyuncunun
 * kendi "sinyalden girişe" ortalamasının 1,5×/2×/2,5×'i (kişisel sınır).
 * Açık işlemi sunucu kapatır: pilotun boşluk kapatması (`resolveGap`,
 * `FK5W04H5`) gibi 1m mumlarla dokunuş sırası — aynı mumda ikisi de değerse
 * ÖNCE SL; çıkış tam seviyeden (`EK1N4HZ1`), süre çıkışı mum kapanışından.
 *
 * Tur aralığı `1m`dir (kalıbın beslendiği mum: dokunuş sırası + pencere
 * zamanı); kural mumu ve ATR `15m` (`IV`, KARAR 6) — `sinyalBul` onu alır.
 *
 * TEKLİF (`P02Teklifi`, tur `karar`ı) SUNUCUDA KURULUR (`teklifKarari`): sinyal
 * + oyuncunun kesmesi + kişisel bitiş + teklif anındaki sefer bakiyesi (P02'de
 * aynı anda tek işlem/teklif → girişe dek bakiye değişmez). İstemci bu kalıpla
 * tur AÇAMAZ (`istemciTurAcamaz`); `POST /sefer/:id/tur` reddeder (TS-1 rotası).
 * `gorulduMs` teklif üstüne yalnız sunucuda, pencere içindeki `GET /sinyaller`
 * ile bir kez yazılır (`sinyal.service.ts`).
 *
 * Birim (§3.3): P1X tamsayı (1 P1X = 1 cent). Dolum ücreti `dolumUcretiP1x`
 * (terminal yuvarlaması); brüt K/Z işaretli, sıfırdan uzağa yuvarlanır; net =
 * brüt − giriş ücreti − çıkış ücreti. Pilot dolar (float) tutar → vektörde
 * fark ≤ 1,5 cent/işlem (üç yuvarlama).
 *
 * ⚠ SAF: DB/Redis/saat yok (saat = `simdiMs` parametresi).
 */
import { z } from 'zod';

import type { Mum } from '../../market/klines.service';
import { KLINE_ARALIK_MS, type KlineAraligi } from '../../market/klines.schema';
import { dolardanP1x } from '../../sk-cekirdek/para.rules';
import { wilderAtr } from '../atr';
import {
  TrainHatasi,
  dolumUcretiP1x,
  sayiSabiti,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAcilisi,
  type KalipAdimi,
  type KalipDolumu,
  type TrainKalibi,
  type TrainSeferDurumu,
  type TurGorunumu,
} from '../kalip.arayuz';

// ─── Sabitler (pilottan aynen; ad = pilot kodundaki ad) ─────────────────────

/**
 * P02 ders sabitleri — pilot satırı + kaynak izi. TS-3 `p02.json` › `sabitler`
 * bu adlarla ve değerlerle yazılır (kalıp adla okur; vektör testi değerleri
 * pilotun kendi sabitleriyle karşılaştırır).
 */
export const P02_SABITLERI: DersSabitleri = Object.freeze({
  /** :210 her dolumda %0,1 (KARAR 3). */
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  /** :213 sembol (Binance akış/klines). */
  SYM: { deger: 'BTCUSDT', kaynakIzi: 'FKM9T2E7' },
  /** :213 kural mumu + ATR 15m (KARAR 6). */
  IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' },
  /** :213 başlangıç VIRTUAL $10.000. */
  START: { deger: 10000, kaynakIzi: 'BK69CW0G' },
  /** :213 bakiye < başlangıç × 0,5 → iflas. */
  BUST: { deger: 0.5, kaynakIzi: 'EP3G0FAK' },
  /** :213 sefer = 30 işlem. */
  TOTAL: { deger: 30, kaynakIzi: 'EP3G0FAK' },
  /** :213 günde en çok 5 işlem. */
  PER_DAY: { deger: 5, kaynakIzi: 'EP3G0FAK' },
  /** :213 kırılım kanalı 20 kapanmış mum. */
  N: { deger: 20, kaynakIzi: 'EP3G0FAK' },
  /** :213 stop 1 × ATR (KARAR 10: değişmez). */
  SLK: { deger: 1, kaynakIzi: 'EKFC0HVF' },
  /** :213 hedef 1,5 × ATR. */
  TPK: { deger: 1.5, kaynakIzi: 'EKFC0HVF' },
  /** :213 süre çıkışı 8 mum (2 saat). */
  HOLD_BARS: { deger: 8, kaynakIzi: 'EP3G0FAK' },
  /** :213 karne: 30 işlem, en derin düşüş ≤ %20. */
  DD_OK: { deger: 20, kaynakIzi: 'EP3G0FAK' },
  /** :297/:315 `CK.atr(cc, 14)` (KARAR 34: Wilder). */
  ATRN: { deger: 14, kaynakIzi: 'AT5HM347' },
  /** :863 mum tamponu `K.length > 120` → ATR penceresi = son 120 kapanmış mum. */
  KMAX: { deger: 120, kaynakIzi: 'AT5HM347' },
  /** :370 boşluk kapatma 1m mumla (dokunuş sırası). */
  GAP_IV: { deger: '1m', kaynakIzi: 'FK5W04H5' },
  /** :225 kişisel sınır en az 5 ölçülen girişten sonra (KARAR 14 b). */
  MIN_N: { deger: 5, kaynakIzi: 'SZQRR08T' },
  /** :225 dağılım ~100 girişte güvenilir (yalnız metin). */
  RELIABLE_N: { deger: 100, kaynakIzi: 'SZQRR08T' },
  /** :225 kişisel sınır çarpanları (ortalamanın ×1,5 / ×2 / ×2,5). */
  MULTS: { deger: '1.5,2,2.5', kaynakIzi: 'SZQRR08T' },
  /** :841 `setRisk` alt sınırı. */
  RISK_MIN: { deger: 0.5, kaynakIzi: 'EP3G0FAK' },
  /** :841 `setRisk` üst sınırı. */
  RISK_MAX: { deger: 50, kaynakIzi: 'EP3G0FAK' },
  /** :841 adım 0,5. */
  RISK_ADIM: { deger: 0.5, kaynakIzi: 'EP3G0FAK' },
  /** :276 `fresh()` başlangıç riski %2. */
  RISK0: { deger: 2, kaynakIzi: 'EP3G0FAK' },
  /** :239 risk çipleri. */
  CHIPS: { deger: '1,2,5,10,20,33', kaynakIzi: 'EP3G0FAK' },
});

function metinSabiti(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad];
  if (!s || typeof s.deger !== 'string' || s.deger.length === 0) throw new RangeError(`train: metin sabiti yok: ${ad}`);
  return s.deger;
}
function sayiListesi(sabitler: DersSabitleri, ad: string): number[] {
  const l = metinSabiti(sabitler, ad).split(',').map(Number);
  if (l.length === 0 || l.some((x) => !Number.isFinite(x) || x <= 0)) throw new RangeError(`train: sayı listesi bozuk: ${ad}`);
  return l;
}
function aralikMs(sabitler: DersSabitleri, ad: string): number {
  const a = metinSabiti(sabitler, ad);
  const ms = (KLINE_ARALIK_MS as Record<string, number>)[a];
  if (!ms) throw new RangeError(`train: bilinmeyen aralık ${ad}=${a}`);
  return ms;
}

/** Kalıbın okuduğu sabitler (tek yer). */
export interface P02Ayari {
  fee: number;
  sym: string;
  iv: KlineAraligi;
  ivMs: number;
  gapIv: KlineAraligi;
  gapMs: number;
  startP1x: number;
  bust: number;
  total: number;
  perDay: number;
  n: number;
  slk: number;
  tpk: number;
  holdMs: number;
  ddOk: number;
  atrN: number;
  kmax: number;
  minN: number;
  reliableN: number;
  mults: number[];
  riskMin: number;
  riskMax: number;
  riskAdim: number;
  risk0: number;
  chips: number[];
}

export function p02Ayari(sabitler: DersSabitleri): P02Ayari {
  const ivMs = aralikMs(sabitler, 'IV');
  return {
    fee: sayiSabiti(sabitler, 'FEE'),
    sym: metinSabiti(sabitler, 'SYM'),
    iv: metinSabiti(sabitler, 'IV') as KlineAraligi,
    ivMs,
    gapIv: metinSabiti(sabitler, 'GAP_IV') as KlineAraligi,
    gapMs: aralikMs(sabitler, 'GAP_IV'),
    startP1x: dolardanP1x(sayiSabiti(sabitler, 'START')),
    bust: sayiSabiti(sabitler, 'BUST'),
    total: sayiSabiti(sabitler, 'TOTAL'),
    perDay: sayiSabiti(sabitler, 'PER_DAY'),
    n: sayiSabiti(sabitler, 'N'),
    slk: sayiSabiti(sabitler, 'SLK'),
    tpk: sayiSabiti(sabitler, 'TPK'),
    // :214 HOLD_MS = HOLD_BARS × IV_MIN × 60000
    holdMs: sayiSabiti(sabitler, 'HOLD_BARS') * ivMs,
    ddOk: sayiSabiti(sabitler, 'DD_OK'),
    atrN: sayiSabiti(sabitler, 'ATRN'),
    kmax: sayiSabiti(sabitler, 'KMAX'),
    minN: sayiSabiti(sabitler, 'MIN_N'),
    reliableN: sayiSabiti(sabitler, 'RELIABLE_N'),
    mults: sayiListesi(sabitler, 'MULTS'),
    riskMin: sayiSabiti(sabitler, 'RISK_MIN'),
    riskMax: sayiSabiti(sabitler, 'RISK_MAX'),
    riskAdim: sayiSabiti(sabitler, 'RISK_ADIM'),
    risk0: sayiSabiti(sabitler, 'RISK0'),
    chips: sayiListesi(sabitler, 'CHIPS'),
  };
}

// ─── Pilot hesap fonksiyonları (birebir; işlem sırası korunur) ──────────────

export type P02Yon = 'LONG' | 'SHORT';
const yonCarpani = (y: P02Yon): 1 | -1 => (y === 'LONG' ? 1 : -1);

/** :257 `sizeFor` — stop olursa kayıp (fiyat farkı + giriş ücreti + stop ücreti) tam riskteki tutar. */
export function sizeFor(fee: number, riskUSD: number, entry: number, sl: number): number {
  return riskUSD / (Math.abs(entry - sl) + fee * entry + fee * sl);
}

/** :259 `fill` — brüt fiyat farkı − giriş ve çıkış dolum ücretleri (dolar; pilotun kendi hesabı). */
export function fill(fee: number, qty: number, entry: number, exit: number, dir: number): { gross: number; fee: number; net: number } {
  const gross = qty * (exit - entry) * dir;
  const f = fee * qty * entry + fee * qty * exit;
  return { gross, fee: f, net: gross - f };
}

/** :261 `plan` — stop/hedef ve ücretli boyut. */
export function plan(a: P02Ayari, riskUSD: number, entry: number, atr: number, dir: number): { sl: number; tp: number; qty: number } {
  const sl = entry - dir * a.slk * atr;
  const tp = entry + dir * a.tpk * atr;
  const qty = sizeFor(a.fee, riskUSD, entry, sl);
  return { sl, tp, qty };
}

/** :269 `beMove` — başa baş için gereken hareket ($ · % · ATR katı; gösterim, KARAR 10 geri bildirimi). */
export function beMove(fee: number, entry: number, dir: number, atr: number | null): { d: number; p: number; x: number | null } {
  const d = (2 * fee * entry) / (dir > 0 ? 1 - fee : 1 + fee);
  return { d, p: (d / entry) * 100, x: atr ? d / atr : null };
}

/** Pilot `today()` → sunucuda UTC günü (§3.9: seri günü UTC; sunucunun oyuncu saat dilimi yetkisi yok). */
export function utcGun(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** :311 bugünün (UTC) [başı, sonu) — teklif sayımı (`sinyal.service`) ve açık karnenin `bugun` alanı aynı sınırdan. */
export function utcGunAraligi(simdiMs: number): { basMs: number; bitisMs: number } {
  const basMs = Date.parse(`${utcGun(simdiMs)}T00:00:00.000Z`);
  return { basMs, bitisMs: basMs + 86_400_000 };
}

/** :311 bugün (UTC) girilen işlem = karar anı bugünün aralığında olan tur (sunucunun teklif sayımıyla birebir). */
export function bugunGirilenSay(kararAnlari: readonly (number | null)[], simdiMs: number): number {
  const { basMs, bitisMs } = utcGunAraligi(simdiMs);
  return kararAnlari.filter((k) => k !== null && k >= basMs && k < bitisMs).length;
}

// ─── Kural (global sinyal) ──────────────────────────────────────────────────

export interface P02Sinyali {
  yon: P02Yon;
  /** Sinyal mumunun açılışı (`SkTrainSinyal.mumMs`). */
  mumMs: number;
  /** Sinyal mumunun kapanışı (pilot `p.t`). */
  kapanisMs: number;
  /** Kapanış fiyatı (pilot `c.c`). */
  kapanis: number;
  /** Kırılan seviye: LONG → 20 mumun tepesi, SHORT → dibi. */
  seviye: number;
  /** Kanal (kural açık, KARAR 5). */
  kanalTepe: number;
  kanalDip: number;
  /** Wilder ATR(14), son `KMAX` kapanmış 15m mum. */
  atr: number;
  /** Sistem sınırı = bir sonraki 15m kapanışı (KARAR 14 b). */
  pencereBitisMs: number;
}

/**
 * :310-321 `onClose` kuralı. `mumlar` eskiden yeniye 15m; yalnız
 * `closeTime < simdiMs` olanlar sayılır (kapanmamış mum karar vermez), son
 * `KMAX` kapanmış mum pencere, değerlendirilen = sonuncu. Kapanmış mum
 * `N + 2`'den azsa ya da ATR yoksa sinyal yok (pilotla aynı).
 */
export function sinyalBul(sabitler: DersSabitleri, mumlar: readonly Mum[], simdiMs: number): P02Sinyali | null {
  const a = p02Ayari(sabitler);
  const cc = mumlar.filter((m) => m.closeTime < simdiMs).slice(-a.kmax);
  for (const m of cc) {
    if (m.closeTime - m.openTime + 1 !== a.ivMs) throw new RangeError(`p02: kural mumu ${a.iv} değil (${m.openTime})`);
  }
  if (cc.length < a.n + 2) return null;
  const c = cc[cc.length - 1]!;
  const prev = cc.slice(-a.n - 1, -1);
  const hh = Math.max(...prev.map((x) => x.high));
  const ll = Math.min(...prev.map((x) => x.low));
  const atr = wilderAtr(cc, a.atrN);
  if (!atr) return null;
  let yon: P02Yon | null = null;
  let seviye = 0;
  if (c.close > hh) {
    yon = 'LONG';
    seviye = hh;
  } else if (c.close < ll) {
    yon = 'SHORT';
    seviye = ll;
  }
  if (!yon) return null;
  return {
    yon, mumMs: c.openTime, kapanisMs: c.closeTime, kapanis: c.close, seviye, kanalTepe: hh, kanalDip: ll, atr,
    pencereBitisMs: c.closeTime + a.ivMs,
  };
}

// ─── Pencere + kişisel sınır (KARAR 14 b) — pilot `PENCERE` (:224-238) ──────

const KESME_DESENI = /^(close|x\d+(?:\.\d+)?)$/;
export const KesmeSemasi = z.string().regex(KESME_DESENI);

function ortalama(lags: readonly number[]): number | null {
  return lags.length ? lags.reduce((p, q) => p + q, 0) / lags.length : null;
}

/** `PENCERE.cutMin` — bir çarpanın dakikası; 5 girişten önce, 'close' ise ya da sistem sınırına varıyorsa null. */
export function kesmeDakikasi(sabitler: DersSabitleri, kesme: unknown, lags: readonly number[]): number | null {
  const a = p02Ayari(sabitler);
  const m = typeof kesme === 'string' && kesme[0] === 'x' ? +kesme.slice(1) : NaN;
  if (!a.mults.includes(m) || lags.length < a.minN) return null;
  const min = Math.max(1, Math.round((ortalama(lags)! * m) / 60000));
  return min * 60000 >= a.ivMs ? null : min;
}

export interface KesmeSecenegi {
  kesme: string;
  carpan: number;
  dakika: number;
}

/** `PENCERE.options` — aynı dakikaya düşenler birleşir, kapanışa varan düşer; 5 girişten önce boş. */
export function kesmeSecenekleri(sabitler: DersSabitleri, lags: readonly number[]): KesmeSecenegi[] {
  const out: KesmeSecenegi[] = [];
  for (const m of p02Ayari(sabitler).mults) {
    const min = kesmeDakikasi(sabitler, 'x' + m, lags);
    if (min != null && !out.some((o) => o.dakika === min)) out.push({ kesme: 'x' + m, carpan: m, dakika: min });
  }
  return out;
}

/** `PENCERE.deadline` — sinyal kapanışı + kişisel sınır (yoksa sistem sınırı). */
export function kisiselBitisMs(sabitler: DersSabitleri, sinyalKapanisMs: number, kesme: string, lags: readonly number[]): number {
  const min = kesmeDakikasi(sabitler, kesme, lags);
  return sinyalKapanisMs + (min == null ? p02Ayari(sabitler).ivMs : min * 60000);
}

/** :405 `lagStats` — sinyalden girişe süre (ortalama + medyan), yalnız gerçek kayıttan. */
export function gecikmeIstatistigi(lags: readonly (number | null | undefined)[]): { n: number; ortalamaMs: number; medyanMs: number } | null {
  const a = lags.filter((v): v is number => v != null && Number.isFinite(v)).sort((p, q) => p - q);
  const n = a.length;
  if (!n) return null;
  return { n, ortalamaMs: a.reduce((p, q) => p + q, 0) / n, medyanMs: n % 2 ? a[(n - 1) / 2]! : (a[n / 2 - 1]! + a[n / 2]!) / 2 };
}

/**
 * KARAR 14 (2) "tetikten girişe" süresi — TEK TANIM (pilot :343): giriş anı −
 * sinyal mumunun kapanışı. Kişisel sınır (`kesmeDakikasi`), karne gecikmesi,
 * `GET /sinyaller` › `kisiselSure` ve `GET /ilerleme` › `kisiselSure` bu sayıyı
 * okur (S-train-etiket, 2026-10-08: `/ilerleme` sinyal SATIRININ yazıldığı
 * andan ölçüyordu — worker gecikmesi kadar kısa, iki ekranda iki sayı).
 */
export function girisGecikmesiMs(kararAniMs: number, sinyalKapanisMs: number): number {
  return Math.max(0, kararAniMs - sinyalKapanisMs);
}

/** Oyuncuya gösterilen kişisel süre: `esik` ölçümden önce YOK (null; KARAR 14 b "5 işlemden sonra"). */
export function kisiselSureOzeti(lags: readonly number[], esik: number): { olcum: number; ortalamaMs: number; medyanMs: number } | null {
  const g = gecikmeIstatistigi(lags);
  return g && g.n >= esik ? { olcum: g.n, ortalamaMs: g.ortalamaMs, medyanMs: g.medyanMs } : null;
}

/** KARAR 14 (a): pencere dolunca görüldüyse "hata" (karnede), görülmediyse "geçerli" (hataya sayılmaz). */
export function kacirmaTuru(teklif: Pick<P02Teklifi, 'gorulduMs' | 'kisiselBitisMs'>): 'KACIRILDI_HATA' | 'KACIRILDI_GECERLI' {
  return teklif.gorulduMs != null && teklif.gorulduMs < teklif.kisiselBitisMs ? 'KACIRILDI_HATA' : 'KACIRILDI_GECERLI';
}

// ─── Teklif (sunucunun açtığı BEKLIYOR tur) ─────────────────────────────────

const pozitif = z.number().finite().positive();
const zamanMs = z.number().int().nonnegative();

export const P02TeklifSemasi = z
  .object({
    sinyalId: z.string().min(1),
    yon: z.enum(['LONG', 'SHORT']),
    sinyalMumMs: zamanMs,
    sinyalKapanisMs: zamanMs,
    kapanis: pozitif,
    seviye: pozitif,
    atr: pozitif,
    pencereBitisMs: zamanMs,
    kesme: KesmeSemasi,
    kisiselBitisMs: zamanMs,
    /** Teklif anındaki sefer bakiyesi (P1X); tek işlem kuralı → girişe dek aynı. */
    bakiyeP1x: z.number().int().positive(),
    /** Pencere içinde görüldüğü an (sunucu yazar; `GET /sinyaller`). */
    gorulduMs: zamanMs.nullable(),
  })
  .strict();
export type P02Teklifi = z.infer<typeof P02TeklifSemasi>;

/** Oyuncunun pilot `S.lags` / `S.cut` karşılığı (geçmiş turlardan türetilir, `sinyal.service`). */
export interface P02OyuncuDurumu {
  kesme: string;
  lags: readonly number[];
  bakiyeP1x: number;
}

/**
 * Pilot `S.lags` + `S.cut` (seferler arası birikir): oyuncunun GİRİLMİŞ P02
 * turları (giriş anına göre). Süre = giriş anı − sinyal kapanışı (:343);
 * kesme = girişle bildirilen son değer (bildirilmediyse önceki; hiç yoksa
 * 'close').
 */
export function oyuncuDurumu(
  girilenler: readonly { kararAniMs: number; sinyalKapanisMs: number; kesme: string | null }[],
  bakiyeP1x: number,
): P02OyuncuDurumu {
  const sirali = [...girilenler].sort((a, b) => a.kararAniMs - b.kararAniMs);
  let kesme = 'close';
  for (const g of sirali) if (g.kesme !== null) kesme = g.kesme;
  return { kesme, lags: sirali.map((g) => girisGecikmesiMs(g.kararAniMs, g.sinyalKapanisMs)), bakiyeP1x };
}

export function teklifKarari(sabitler: DersSabitleri, sinyal: P02Sinyali & { sinyalId: string }, oyuncu: P02OyuncuDurumu): P02Teklifi {
  return P02TeklifSemasi.parse({
    sinyalId: sinyal.sinyalId, yon: sinyal.yon, sinyalMumMs: sinyal.mumMs, sinyalKapanisMs: sinyal.kapanisMs,
    kapanis: sinyal.kapanis, seviye: sinyal.seviye, atr: sinyal.atr, pencereBitisMs: sinyal.pencereBitisMs,
    kesme: oyuncu.kesme, kisiselBitisMs: kisiselBitisMs(sabitler, sinyal.kapanisMs, oyuncu.kesme, oyuncu.lags),
    bakiyeP1x: oyuncu.bakiyeP1x, gorulduMs: null,
  });
}

/**
 * :311-312 `onClose` oyuncu koşulu: sefer aktif, açık işlem ya da bekleyen
 * sinyal yok, bugün (UTC) girilen işlem < PER_DAY. (Canlı fiyat koşulu
 * `canliFiyatGerekir` ile motorda.)
 */
export function teklifUygunMu(
  sabitler: DersSabitleri,
  d: { seferDurumu: TrainSeferDurumu; acikVeyaBekleyenTur: boolean; bugunGirilen: number },
): boolean {
  return d.seferDurumu === 'ACIK' && !d.acikVeyaBekleyenTur && d.bugunGirilen < p02Ayari(sabitler).perDay;
}

/**
 * :306 `canNew` — biten (BITTI | IFLAS) seferden sonra yeni sefer ERTESİ GÜN
 * (UTC). Açık sefer varken hayır; hiç sefer yoksa evet. VOID sefer dersin
 * sonu değildir → beklemez.
 */
export function yeniSeferAcilabilirMi(son: { durum: TrainSeferDurumu; bittiMs: number | null } | null, simdiMs: number): boolean {
  if (!son) return true;
  if (son.durum === 'ACIK') return false;
  if (son.durum === 'VOID') return true;
  return son.bittiMs === null || utcGun(son.bittiMs) !== utcGun(simdiMs);
}

/**
 * Blok 533 · KARAR 139: yeni sefer kapalıysa AÇILACAĞI an = bitişten sonraki ilk 00:00 UTC (gerçek saat; istemci
 * bunu yazar, geri sayımı bundan yapar). Açılabiliyorsa ya da açık sefer varsa null (açık sefer zaten döner).
 */
export function yeniSeferAcilisMs(son: { durum: TrainSeferDurumu; bittiMs: number | null } | null, simdiMs: number): number | null {
  if (!son || son.durum === 'ACIK' || son.bittiMs === null || yeniSeferAcilabilirMi(son, simdiMs)) return null;
  return (Math.floor(son.bittiMs / 86_400_000) + 1) * 86_400_000;
}

// ─── Giriş kararı (uç işleyicisi: `POST /tur/:id/karar` gövdesi) ────────────

/** `{ karar: { riskYuzde, kesme? } }` — `kesme` bir SONRAKİ sinyalden geçerli (pilot "Entry cutoff"). */
export const P02GirisKarariSemasi = z.object({ riskYuzde: z.number().finite(), kesme: KesmeSemasi.optional() }).strict();
export type P02GirisKarari = z.infer<typeof P02GirisKarariSemasi>;

export interface P02Giris {
  riskYuzde: number;
  /** Riskteki tutar ($, pilot `riskUSD`). */
  riskUsd: number;
  fiyat: number;
  atr: number;
  sl: number;
  tp: number;
  adet: number;
  t0Ms: number;
  /** Süre çıkışı anı (t0 + 2 saat). */
  bitisMs: number;
  /** Sinyalden girişe (KARAR 14 b kişisel süre). */
  gecikmeMs: number;
  kesme: string | null;
}

export interface P02Durumu {
  giris: P02Giris | null;
}

/**
 * Blok 533 (DENETIM-KAYIP P02 #3/#21): açık işlemin oyuncuya görünen hâli — iç durumdan (`_motor`) stop/hedef/
 * süre sonu/boyut/risk; teklif bekliyorsa kişisel pencere sonu. `canli` (son TAZE fiyat; null = OFFLINE) varsa
 * açık brüt · ücret · net kapanış formülüyle (`fill`, çıkış = şimdiki fiyat). Hesap sunucuda (§3.11).
 */
export function p02GorunurDurum(sabitler: DersSabitleri, d: P02Durumu | null, teklif: { yon: P02Yon; kisiselBitisMs: number }, canli?: { fiyat: number; zamanMs: number } | null) {
  const a = p02Ayari(sabitler);
  const g = d?.giris ?? null;
  const acik = g && canli && canli.fiyat > 0 ? fill(a.fee, g.adet, g.fiyat, canli.fiyat, yonCarpani(teklif.yon)) : null;
  return {
    yon: teklif.yon,
    pencereBitisMs: g ? null : teklif.kisiselBitisMs,
    giris: g
      ? { fiyat: g.fiyat, sl: g.sl, tp: g.tp, adet: g.adet, atr: g.atr, riskYuzde: g.riskYuzde, riskP1x: dolardanP1x(g.riskUsd), girisMs: g.t0Ms, bitisMs: g.bitisMs }
      : null,
    canli: g && canli && acik
      ? { fiyat: canli.fiyat, zamanMs: canli.zamanMs, acik: { brutP1x: isaretliP1x(acik.gross), ucretP1x: isaretliP1x(acik.fee), netP1x: isaretliP1x(acik.net) } }
      : null,
  };
}

/** Riskin pilot sınırları içinde ve 0,5 adımında olması (`setRisk`, :841). */
export function riskGecerliMi(a: P02Ayari, r: number): boolean {
  return Number.isFinite(r) && r >= a.riskMin && r <= a.riskMax && Math.round(r / a.riskAdim) * a.riskAdim === r;
}

/**
 * Önizleme (gösterim, §3.11 istemcide hesap yok): verilen % ve fiyatla stop/
 * hedef, boyut, stop'ta ve hedefte net, giriş ücreti — pilot `fillTpsl`
 * (:534) satırlarının sayıları, P1X.
 */
export function girisOnizlemesi(sabitler: DersSabitleri, teklif: P02Teklifi, riskYuzde: number, fiyat: number) {
  const a = p02Ayari(sabitler);
  const dir = yonCarpani(teklif.yon);
  const riskUSD = ((teklif.bakiyeP1x / 100) * riskYuzde) / 100;
  const pl = plan(a, riskUSD, fiyat, teklif.atr, dir);
  const atSL = fill(a.fee, pl.qty, fiyat, pl.sl, dir);
  const atTP = fill(a.fee, pl.qty, fiyat, pl.tp, dir);
  return {
    riskYuzde,
    riskP1x: dolardanP1x(riskUSD),
    sl: pl.sl,
    tp: pl.tp,
    adet: pl.qty,
    stopNetP1x: isaretliP1x(atSL.net),
    hedefNetP1x: isaretliP1x(atTP.net),
    stopUcretP1x: dolardanP1x(atSL.fee),
    /** Boyutun bakiyeye oranı (pilot "n.n×", tavan yok — `EP3G0FAK`). */
    kaldiracKati: (pl.qty * fiyat) / (teklif.bakiyeP1x / 100),
  };
}

/** İşaretli dolar → P1X (sıfırdan uzağa yuvarlama; `dolardanP1x` negatif almaz). */
export function isaretliP1x(usd: number): number {
  return Math.sign(usd) * dolardanP1x(Math.abs(usd));
}

// ─── Kalıp ──────────────────────────────────────────────────────────────────

function mumAraligiDenetle(a: P02Ayari, mumlar: readonly Mum[]): void {
  for (const m of mumlar) {
    if (m.closeTime - m.openTime + 1 !== a.gapMs) throw new RangeError(`p02: tur mumu ${a.gapIv} değil (${m.openTime})`);
  }
}

function dolum(zamanMs: number, fiyat: number, adet: number, yon: 'BUY' | 'SELL', fee: number, kaynak: string): KalipDolumu {
  return { zamanMs, fiyat, adet, yon, ucretP1x: dolumUcretiP1x(fiyat, adet, fee), kaynak };
}

function dogrula(sabitler: DersSabitleri, karar: unknown): P02Teklifi {
  const r = P02TeklifSemasi.safeParse(karar);
  if (!r.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid signal offer', { sorunlar: r.error.issues.map((i) => i.path.join('.')) });
  const t = r.data;
  const a = p02Ayari(sabitler);
  const sorun =
    t.sinyalKapanisMs !== t.sinyalMumMs + a.ivMs - 1 ? 'sinyalKapanisMs'
    : t.pencereBitisMs !== t.sinyalKapanisMs + a.ivMs ? 'pencereBitisMs'
    : !(t.kisiselBitisMs > t.sinyalKapanisMs && t.kisiselBitisMs <= t.pencereBitisMs) ? 'kisiselBitisMs'
    : t.yon === 'LONG' ? (t.kapanis > t.seviye ? null : 'seviye')
    : t.kapanis < t.seviye ? null : 'seviye';
  if (sorun) throw new TrainHatasi('INVALID_DECISION', 'Invalid signal offer', { sorun });
  if (t.kesme !== 'close' && !a.mults.includes(+t.kesme.slice(1))) throw new TrainHatasi('INVALID_DECISION', 'Invalid entry cutoff', { kesme: t.kesme });
  if (t.gorulduMs !== null && !(t.gorulduMs > t.sinyalKapanisMs && t.gorulduMs < t.kisiselBitisMs)) {
    throw new TrainHatasi('INVALID_DECISION', 'Invalid seen mark', { gorulduMs: t.gorulduMs });
  }
  return t;
}

function ac(sabitler: DersSabitleri, _karar: P02Teklifi, canli: CanliFiyat | null): KalipAcilisi<P02Durumu> {
  const a = p02Ayari(sabitler);
  // :311 `st !== 'live'` → teklif yok. Tazeliği motor ölçer (`canliFiyatGerekir`); sembol burada.
  if (canli && canli.sembol !== a.sym) throw new RangeError(`p02: canlı fiyat sembolü ${canli.sembol} ≠ ${a.sym}`);
  return { durum: 'BEKLIYOR', sembol: a.sym, aralik: a.gapIv, dolumlar: [], durumVerisi: { giris: null } };
}

/** :336-346 `openTrade` — pencere içinde, canlı fiyattan; sinyalden girişe süre kaydedilir. */
function kararVer(
  sabitler: DersSabitleri,
  tur: TurGorunumu<P02Teklifi, P02Durumu>,
  karar: unknown,
  canli: CanliFiyat | null,
  simdiMs: number,
): KalipAdimi<P02Durumu> {
  const a = p02Ayari(sabitler);
  if (tur.durum !== 'BEKLIYOR') throw new TrainHatasi('INVALID_DECISION', 'Signal already taken', { durum: tur.durum });
  const g = P02GirisKarariSemasi.safeParse(karar);
  if (!g.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid entry', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
  if (!riskGecerliMi(a, g.data.riskYuzde)) throw new TrainHatasi('INVALID_DECISION', 'Risk out of range', { riskYuzde: g.data.riskYuzde });
  if (g.data.kesme !== undefined && g.data.kesme !== 'close' && !a.mults.includes(+g.data.kesme.slice(1))) {
    throw new TrainHatasi('INVALID_DECISION', 'Invalid entry cutoff', { kesme: g.data.kesme });
  }
  const t = tur.karar;
  // :338 pencere doldu → giriş yok (kaçırma kaydını pencere sonu yazar; giriş denemesi türü değiştirmez).
  if (simdiMs >= t.kisiselBitisMs) throw new TrainHatasi('WINDOW_CLOSED', 'Signal window closed', { kisiselBitis: t.kisiselBitisMs });
  // :339 canlı fiyat yoksa açılmaz (tazelik motorda; burada varlık + sembol).
  if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale');
  if (canli.sembol !== a.sym) throw new RangeError(`p02: canlı fiyat sembolü ${canli.sembol} ≠ ${a.sym}`);
  const dir = yonCarpani(t.yon);
  const r = g.data.riskYuzde;
  const riskUSD = ((t.bakiyeP1x / 100) * r) / 100;
  const entry = canli.fiyat;
  const pl = plan(a, riskUSD, entry, t.atr, dir);
  const giris: P02Giris = {
    riskYuzde: r, riskUsd: riskUSD, fiyat: entry, atr: t.atr, sl: pl.sl, tp: pl.tp, adet: pl.qty,
    t0Ms: simdiMs, bitisMs: simdiMs + a.holdMs, gecikmeMs: Math.max(0, simdiMs - t.sinyalKapanisMs), kesme: g.data.kesme ?? null,
  };
  return {
    durum: 'ACIK',
    dolumlar: [dolum(simdiMs, entry, pl.qty, dir > 0 ? 'BUY' : 'SELL', a.fee, 'canli-1s')],
    durumVerisi: { giris },
  };
}

/**
 * BEKLIYOR: kapanışı kişisel bitişe varan ilk 1m mumda pencere dolar →
 * kaçırma türü (`kacirmaTuru`). ACIK: :367-381 `resolveGap` — giriş
 * dakikasından itibaren her 1m mumda önce SL, sonra TP, sonra süre
 * (`closeTime ≥ bitiş` → mum kapanışından çıkış).
 */
function ilerlet(sabitler: DersSabitleri, tur: TurGorunumu<P02Teklifi, P02Durumu>, mumlar: readonly Mum[]): KalipAdimi<P02Durumu> {
  const a = p02Ayari(sabitler);
  mumAraligiDenetle(a, mumlar);
  const t = tur.karar;
  const ayni: KalipAdimi<P02Durumu> = { durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi };

  if (tur.durum === 'BEKLIYOR') {
    const dolan = mumlar.find((m) => m.closeTime >= t.kisiselBitisMs);
    if (!dolan) return ayni;
    const tur2 = kacirmaTuru(t);
    return {
      durum: tur2,
      dolumlar: [],
      durumVerisi: tur.durumVerisi,
      sonuc: {
        kacirma: tur2 === 'KACIRILDI_HATA' ? 'hata' : 'gecerli',
        yon: t.yon, sinyalKapanisMs: t.sinyalKapanisMs, kisiselBitisMs: t.kisiselBitisMs, kesme: t.kesme, gorulduMs: t.gorulduMs,
      },
    };
  }

  if (tur.durum !== 'ACIK') return ayni;
  const g = tur.durumVerisi.giris;
  const giris = tur.dolumlar[0];
  if (!g || !giris) throw new RangeError('p02: açık turda giriş kaydı yok');
  const dir = yonCarpani(t.yon);
  const t0Dakika = g.t0Ms - (g.t0Ms % a.gapMs);
  for (const m of mumlar) {
    if (m.openTime < t0Dakika) continue;
    const hitSL = dir > 0 ? m.low <= g.sl : m.high >= g.sl;
    const hitTP = dir > 0 ? m.high >= g.tp : m.low <= g.tp;
    let exit: number;
    let neden: 'SL' | 'TP' | 'TIME';
    if (hitSL) {
      exit = g.sl;
      neden = 'SL';
    } else if (hitTP) {
      exit = g.tp;
      neden = 'TP';
    } else if (m.closeTime >= g.bitisMs) {
      exit = m.close;
      neden = 'TIME';
    } else continue;
    const cikis = dolum(m.closeTime, exit, g.adet, dir > 0 ? 'SELL' : 'BUY', a.fee, `mum-${a.gapIv}:${m.openTime}`);
    const f = fill(a.fee, g.adet, g.fiyat, exit, dir);
    const brutP1x = isaretliP1x(f.gross);
    const ucretP1x = giris.ucretP1x + cikis.ucretP1x;
    const netP1x = brutP1x - ucretP1x;
    const bakiyeSonrasiP1x = t.bakiyeP1x + netP1x;
    const be = beMove(a.fee, g.fiyat, dir, g.atr);
    return {
      durum: 'KAPANDI',
      dolumlar: [cikis],
      durumVerisi: tur.durumVerisi,
      netP1x,
      // :353 bakiye başlangıcın yarısının altına inerse iflas (TOTAL'e varış motorda: hedefTur).
      ...(bakiyeSonrasiP1x < a.startP1x * a.bust ? { seferSonu: 'IFLAS' as const } : {}),
      sonuc: {
        neden, yon: t.yon, riskYuzde: g.riskYuzde, riskP1x: dolardanP1x(g.riskUsd), girisFiyati: g.fiyat, cikisFiyati: exit,
        sl: g.sl, tp: g.tp, adet: g.adet, atr: g.atr, brutP1x, ucretP1x, netP1x, bakiyeSonrasiP1x,
        gecikmeMs: g.gecikmeMs, kesme: g.kesme, sinyalKapanisMs: t.sinyalKapanisMs, cikisMumMs: m.openTime, kapanisMs: m.closeTime,
        basaBas: { hareket: be.d, yuzde: be.p, atrKati: be.x },
      },
    };
  }
  return ayni;
}

export const sinyalSeferiKalibi: TrainKalibi<P02Teklifi, P02Durumu> & { readonly istemciTurAcamaz: true } = {
  id: 'sinyal-seferi',
  canliFiyatGerekir: true,
  istemciTurAcamaz: true,
  dogrula,
  ac,
  ilerlet,
  kararVer,
};

// ─── Karne (pilot `stats` :384-403 + KARAR 14 kaçırma/süre) ─────────────────

export interface P02KarneIslemi {
  riskYuzde: number;
  netP1x: number;
  bakiyeSonrasiP1x: number;
  ucretP1x: number;
  brutP1x: number;
  neden: 'SL' | 'TP' | 'TIME';
  /** Blok 533: işlemin kapandığı an (eğrinin gün ayracı; eski kayıtta yok → null). */
  kapanisMs?: number | null;
}

/**
 * Sefer karnesi — sayılar sunucuda (§3.11). Tutarlar P1X; yüzdeler pilotla
 * aynı formül (`stats`). Cümle metni içeriktir (TS-3 `sonucCumleleri`).
 */
export function p02Karnesi(
  sabitler: DersSabitleri,
  g: {
    durum: TrainSeferDurumu; islemler: readonly P02KarneIslemi[]; kacirmalar: readonly ('KACIRILDI_GECERLI' | 'KACIRILDI_HATA')[]; lags: readonly number[];
    /** Blok 542-b: seferin turlarının karar anları + şimdi (yalnız açık karne; sefer bitince `bugun` null). */
    bugun?: { kararAnlari: readonly (number | null)[]; simdiMs: number };
  },
) {
  const a = p02Ayari(sabitler);
  const start = a.startP1x;
  const trades = g.islemler;
  const bals = [start, ...trades.map((x) => x.bakiyeSonrasiP1x)];
  let peak = start, maxDD = 0, ddPeak = start, ddLow = start, ddAt = 0, peakAt = 0, pk = 0;
  bals.forEach((b, i) => {
    if (b > peak) { peak = b; pk = i; }
    const dd = (peak - b) / peak;
    if (dd > maxDD) { maxDD = dd; ddPeak = peak; ddLow = b; ddAt = i; peakAt = pk; }
  });
  const rs = trades.map((x) => x.riskYuzde);
  const n = rs.length;
  const avg = n ? rs.reduce((p, q) => p + q, 0) / n : null;
  const sd = n ? Math.sqrt(rs.reduce((p, q) => p + (q - avg!) ** 2, 0) / n) : null;
  const kayipSerisi = (tr: readonly P02KarneIslemi[]) => { let k = 0; for (let i = tr.length - 1; i >= 0 && tr[i]!.netP1x < 0; i--) k++; return k; };
  const after: number[] = [], other: number[] = [];
  trades.forEach((x, i) => (kayipSerisi(trades.slice(0, i)) >= 2 ? after : other).push(x.riskYuzde));
  const mean = (l: number[]) => (l.length ? l.reduce((p, q) => p + q, 0) / l.length : null);
  let run = 0;
  for (let i = ddAt; i >= 1 && trades[i - 1]!.netP1x < 0; i--) run++;
  const cur = bals[bals.length - 1]!;
  return {
    durum: g.durum,
    n,
    bakiyeP1x: cur,
    // R3-PLAN (g) · KARAR 146: bakiye ÷ başlangıç − 1 (mini kart %); başlangıç 0 → null (KARAR 39, bölme yok).
    degisimYuzde: start > 0 ? (cur / start - 1) * 100 : null,
    tepeP1x: peak,
    // Blok 542-b · KARAR 146: iflas eşiği = başlangıç × BUST (kapanıştaki `seferSonu: 'IFLAS'` sınırıyla aynı hesap).
    iflasEsigiP1x: start * a.bust,
    // Blok 542-b · KARAR 146: bugün (UTC) girilen işlem / günlük sınır (PER_DAY) — teklif sayımıyla aynı kural.
    bugun: g.durum === 'ACIK' && g.bugun ? { girilen: bugunGirilenSay(g.bugun.kararAnlari, g.bugun.simdiMs), sinir: a.perDay } : null,
    kazanc: trades.filter((x) => x.netP1x > 0).length,
    kayip: trades.filter((x) => x.netP1x < 0).length,
    enDerinDususYuzde: maxDD * 100,
    dususTepeP1x: ddPeak,
    dususDipP1x: ddLow,
    dususIslem: ddAt,
    tepeIslem: peakAt,
    geriCikisYuzde: maxDD > 0 ? (ddPeak / ddLow - 1) * 100 : 0,
    simdiGeriCikisYuzde: (peak / cur - 1) * 100,
    riskMin: n ? Math.min(...rs) : null,
    riskMax: n ? Math.max(...rs) : null,
    riskOrt: avg,
    riskSd: sd,
    ikiKayipSonrasiRisk: mean(after),
    digerRisk: mean(other),
    ikiKayipSonrasiN: after.length,
    kayipSerisi: run,
    kayipSerisiBaslangicP1x: bals[ddAt - run]!,
    sabitRisk: n > 0 && rs.every((r) => r === rs[0]),
    ucretP1x: trades.reduce((p, x) => p + x.ucretP1x, 0),
    brutP1x: trades.reduce((p, x) => p + x.brutP1x, 0),
    hedefSayisi: trades.filter((x) => x.neden === 'TP').length,
    /** :71 (kare 5) 30 işlem ve en derin düşüş ≤ DD_OK (EVEN KEEL koşulu; rozet KARAR 4 tablosunda). */
    dusukDusus: g.durum === 'BITTI' && maxDD * 100 <= a.ddOk,
    kacirma: { gecerli: g.kacirmalar.filter((k) => k === 'KACIRILDI_GECERLI').length, hata: g.kacirmalar.filter((k) => k === 'KACIRILDI_HATA').length },
    gecikme: gecikmeIstatistigi(g.lags),
    /**
     * Blok 533 (DENETIM-KAYIP P02 #30, pilot bakiye eğrisi): başlangıç + her işlemden sonraki bakiye (pilot `bals`)
     * ve kapanış anı (gün ayracı). Çizim istemcinin; sayılar buradan (istemci toplamaz).
     */
    egri: [{ islem: 0, bakiyeP1x: start, zamanMs: null }, ...trades.map((x, i) => ({ islem: i + 1, bakiyeP1x: x.bakiyeSonrasiP1x, zamanMs: x.kapanisMs ?? null }))],
  };
}
