/**
 * TRAIN · USDⓈ-M PERPETUAL KAYNAĞI (P08-perp, 2026-10-02/03) — DERSLER KARAR 33 · 40 · 41.
 *
 * P08'in piyasası Binance USDⓈ-M BTCUSDT perpetual'dır (KARAR 40): dolum perp
 * SON İŞLEM fiyatından, tasfiye tetiği MARK PRICE, oyuncu yokken kapanmış 1m
 * mark mumu (`markPriceKlines`); funding gerçek kayıttan (KARAR 41). Bütün
 * uçlar anahtarsız kamu verisidir (gizli değer yok); ölçüm 2026-10-03 01:13Z:
 * istek p50 347 ms · mark yaşı p50 838 ms · son işlem yaşı p50 556 ms · saat
 * farkı p50 −21 ms (n = 12) → tazelik sınırı yine `strike.fiyat.ts › TAZE_MS`.
 *
 * Canlı 1s perp akışı sistemde YOK (`binance.service` yalnız spot işlem akışını
 * yazar). "O anın fiyatı" (KARAR 42 a) bu yüzden karar anında borsanın kendi
 * son perp işlemidir (`aggTrades?limit=1`: fiyat · zaman · işlem kimliği a) —
 * KARAR 42 (a)'nın aggTrades yedeğiyle aynı kaynak sınıfı; tahmin/önbellek yok.
 *
 * FUNDING ANI: `premiumIndex.nextFundingTime` (açılışta) ve kayıtlar
 * (`fundingRate`); kaydın `fundingTime`ı anın birkaç ms sonrasıdır (ölçüm:
 * +0…+5 ms) → kaydın NOMİNAL anı = dakikaya aşağı yuvarlanmış zaman. Aralık
 * uydurulmaz: sıradaki an bir sonraki kayıttan, yoksa canlı `nextFundingTime`dan.
 *
 * Kopuş (KARAR 33): kaynak cevap vermezse `null` → çağıran bekler/dener,
 * tavanda VOID. Boş dizi başarının şekli değildir (mum için); funding'de boş
 * dizi = "kayıt henüz yok" (gerçek), ayrı ele alınır.
 *
 * IP BÜTÇESİ (X26 · DENETIM-INIS-SP15-M2 N4): son işlem (`aggTrades?limit=1`,
 * ağırlık 20), mark (`premiumIndex`, 1) ve funding (`fundingRate`, 1) okumaları
 * P15 ve mark-klines ile AYNI IP sayacından ayırır (`market/fapi.butce.ts`,
 * atomik `INCRBY`); 429/418 beklemesi sürüyorsa ya da sayaç `P08_FAPI_TAVANI`nı
 * geçecekse kaynağa gidilmez → null (kopuş, KARAR 33). P08 en yüksek tavanda:
 * açık pozisyonun dolum/tetik okuması IP'yi en son bırakan yoldur.
 */
import axios from 'axios';

import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { P08_FAPI_TAVANI, P15_FAPI_TAVANI, fapiAyir, fapiCevapYaz, type FapiRedisi } from '../market/fapi.butce';
import type { Mum } from '../market/klines.service';
import { BINANCE_AJANI } from './binance.ajani';
import type { FundingOlayi, MarkAraligi } from './kalip.arayuz';
import { ISTEK_ZAMAN_ASIMI_MS, binanceMumKaynagi, kapanmisMumlar, sonHazirMumMs, type MumKaynagi, type PerpHatKaynagi } from './mum.service';

export const PERP_REST = 'https://fapi.binance.com/fapi/v1';
/** X26 · N4: P08 perp hattının IP tavanı (2400'den 100 pay; P15 2000, mark-klines 1200 bunun altında durur). */
export { P08_FAPI_TAVANI } from '../market/fapi.butce';
/** Uç ağırlıkları: `aggTrades?limit=1` 20 (DENETIM-INIS-SP15-2 ölçümü) · `premiumIndex?symbol=` 1 · `fundingRate` 1 (temkinli) · `klines?limit=1` 1. */
export const PERP_AGIRLIK = { aggTrades: 20, premiumIndex: 1, fundingRate: 1, klines: 1 } as const;
const DK = 60_000;
const BASLIK = { 'User-Agent': 'CryptoHighway-Server/Train' };

export interface PerpIslemi {
  fiyat: number;
  zamanMs: number;
  /** aggTrade kimliği (a) — dolum kaynağı `perp-son-islem:<a>`. */
  kimlik: number;
}

export interface MarkFiyati {
  fiyat: number;
  zamanMs: number;
  /** Borsanın ilan ettiği sıradaki funding anı (ms). */
  sonrakiFundingMs: number;
}

/** Funding kaydı (`fapi/v1/fundingRate` satırı). */
export interface FundingKaydi {
  /** Kaydın ham zamanı (ms; anın +0…+5 ms sonrası). */
  kayitMs: number;
  /** Nominal an = dakikaya aşağı yuvarlanmış kayıt zamanı (ilan edilen `nextFundingTime` ile aynı). */
  anMs: number;
  oran: number;
  markPrice: number;
}

export interface PerpKaynagi {
  /** Borsanın SON perp işlemi; yoksa/hata → null. */
  sonIslem(sembol: string): Promise<PerpIslemi | null>;
  /** Canlı mark price + sıradaki funding anı; hata → null. */
  mark(sembol: string): Promise<MarkFiyati | null>;
  /** 1m mark mumları (`markPriceKlines`; satır biçimi klines ile aynı). */
  markMumlari: MumKaynagi;
  /** [basMs, sonMs] funding kayıtları (eskiden yeniye); hata → null, kayıt yoksa []. */
  fundingKayitlari(sembol: string, basMs: number, sonMs: number): Promise<FundingKaydi[] | null>;
}

const sayi = (v: unknown): number => (typeof v === 'number' ? v : Number(v));
export const nominalAn = (kayitMs: number): number => Math.floor(kayitMs / DK) * DK;

export function fundingSatiri(r: unknown): FundingKaydi | null {
  const x = r as { fundingTime?: unknown; fundingRate?: unknown; markPrice?: unknown } | null;
  if (!x || typeof x !== 'object') return null;
  const kayitMs = sayi(x.fundingTime), oran = sayi(x.fundingRate), markPrice = sayi(x.markPrice);
  if (!Number.isSafeInteger(kayitMs) || !Number.isFinite(oran) || !(markPrice > 0) || !Number.isFinite(markPrice)) return null;
  return { kayitMs, anMs: nominalAn(kayitMs), oran, markPrice };
}

/** X26 · N4: bütçe ortamı (test sahte Redis + sahte saat verir). */
export interface PerpButceOrtami {
  redis: FapiRedisi;
  saat(): number;
}
// #436 istisna: Binance IP bütçesi borsanın duvar saatiyle sayılır; sunum ofseti buraya girmez (Train duvar saatinde, #436 yol 1).
const varsayilanButce = (): PerpButceOrtami => ({ redis: redisClient, saat: () => Date.now() });

/** Bütçeli fapi okuması: ayır → istek → sayaç düzelt / 429-418 beklemesi. Ayrılamazsa hata (çağıran null döner). */
async function al(b: PerpButceOrtami, tavan: number, uc: keyof typeof PERP_AGIRLIK, params: Record<string, string | number>): Promise<unknown> {
  const simdiMs = b.saat();
  const ayir = await fapiAyir(b.redis, simdiMs, PERP_AGIRLIK[uc], tavan, `perp-${uc}`);
  if (!ayir.tamam) throw new Error(`fapi ${ayir.neden} (${ayir.bekleMs} ms)`);
  try {
    const { data, status, headers } = await axios.get(`${PERP_REST}/${uc}`, { params, headers: BASLIK, timeout: ISTEK_ZAMAN_ASIMI_MS, httpsAgent: BINANCE_AJANI });
    await fapiCevapYaz(b.redis, simdiMs, { status, headers }, `perp-${uc}`);
    return data;
  } catch (err) {
    const cevap = (err as { response?: { status?: number; headers?: unknown } })?.response;
    if (cevap) await fapiCevapYaz(b.redis, simdiMs, cevap, `perp-${uc}`);
    throw err;
  }
}

export function binancePerpKaynagi(b: PerpButceOrtami = varsayilanButce()): PerpKaynagi {
  return {
    async sonIslem(sembol) {
      try {
        const d = await al(b, P08_FAPI_TAVANI, 'aggTrades', { symbol: sembol, limit: 1 });
        const x = Array.isArray(d) ? (d[0] as { a?: unknown; p?: unknown; T?: unknown } | undefined) : undefined;
        const a = sayi(x?.a), p = sayi(x?.p), T = sayi(x?.T);
        return Number.isSafeInteger(a) && Number.isSafeInteger(T) && p > 0 && Number.isFinite(p) ? { fiyat: p, zamanMs: T, kimlik: a } : null;
      } catch (error) {
        logger.warn('sk.train.perp_islem_failed', { sembol, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
    async mark(sembol) {
      try {
        const d = (await al(b, P08_FAPI_TAVANI, 'premiumIndex', { symbol: sembol })) as { markPrice?: unknown; time?: unknown; nextFundingTime?: unknown } | null;
        const fiyat = sayi(d?.markPrice), zamanMs = sayi(d?.time), sonrakiFundingMs = sayi(d?.nextFundingTime);
        return fiyat > 0 && Number.isFinite(fiyat) && Number.isSafeInteger(zamanMs) && Number.isSafeInteger(sonrakiFundingMs) && sonrakiFundingMs > 0
          ? { fiyat, zamanMs, sonrakiFundingMs }
          : null;
      } catch (error) {
        logger.warn('sk.train.perp_mark_failed', { sembol, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
    markMumlari: binanceMumKaynagi(`${PERP_REST}/markPriceKlines`, { ...b, tavan: P08_FAPI_TAVANI, ne: 'p08-markPriceKlines' }), // X50 · N4
    async fundingKayitlari(sembol, basMs, sonMs) {
      try {
        const d = await al(b, P08_FAPI_TAVANI, 'fundingRate', { symbol: sembol, startTime: basMs, endTime: sonMs, limit: 1000 });
        if (!Array.isArray(d)) return null;
        const r = d.map(fundingSatiri);
        if (r.some((x) => x === null)) return null;
        return (r as FundingKaydi[]).filter((x) => x.kayitMs >= basMs && x.kayitMs <= sonMs).sort((a, b) => a.kayitMs - b.kayitMs);
      } catch (error) {
        logger.warn('sk.train.perp_funding_failed', { sembol, basMs, sonMs, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
  };
}

// ─── Funding olayı (tip `kalip.arayuz.ts`te — kalıp saf kalır) ───────────────

export function fundingOlayi(k: FundingKaydi, sonrakiFundingMs: number): FundingOlayi {
  const t = k.anMs - 1;
  return {
    openTime: t, closeTime: t, open: k.markPrice, high: k.markPrice, low: k.markPrice, close: k.markPrice, volume: 0,
    olay: 'funding', anMs: k.anMs, kayitMs: k.kayitMs, oran: k.oran, markPrice: k.markPrice, sonrakiFundingMs,
    kaynak: `funding:${k.kayitMs}`,
  };
}

// ─── Girdi kurucu (hat + karar öncesi aynı yol) ─────────────────────────────

export interface PerpGirdisi {
  /** Kalıba verilecek girdiler (kapanmış 1m mark mumları + en çok bir funding olayı), zaman sırasında. */
  girdi: Mum[];
  /** Kaynağın veremediği ilk an (mum ya da funding kaydı) → deneme, tavanda VOID (KARAR 33); yoksa null. */
  eksikMs: number | null;
  /** Funding anı geçti, anı biten mum işlendi ama kayıt henüz yayımlanmadı (deneme sayılır). */
  fundingBekliyorMs: number | null;
  /** Eksik/bekleyen anın kaynağı (VOID ayrıntısı): `markPriceKlines` · `fundingRate` · `premiumIndex`. */
  eksikKaynak?: 'markPriceKlines' | 'fundingRate' | 'premiumIndex';
}

/**
 * Turun sıradaki girdileri: `siradakiMs`ten (sıradaki 1m mumun açılışı)
 * başlayarak kapanmış mark mumları; funding anı (`olayMs`) geldiyse önce anı
 * biten muma kadar, sonra kayıt (olay), sonra anın ötesindeki mumlar (bir
 * sonraki ana dek). Mum eksikse ondan sonrası verilmez (sıra bozulmaz).
 */
export async function perpGirdisi(
  k: PerpKaynagi, sembol: string, siradakiMs: number, olayMs: number | null, simdiMs: number,
): Promise<PerpGirdisi> {
  const sonHazir = sonHazirMumMs('1m', simdiMs);
  const ust = olayMs !== null ? Math.min(sonHazir, olayMs - DK) : sonHazir;
  const girdi: Mum[] = [];
  let sirada = siradakiMs;
  if (sirada <= ust) {
    const r = await kapanmisMumlar(k.markMumlari, sembol, '1m', sirada, ust, simdiMs);
    girdi.push(...r.mumlar);
    sirada += r.mumlar.length * DK;
    if (r.eksikMs !== null) return { girdi, eksikMs: r.eksikMs, fundingBekliyorMs: null, eksikKaynak: 'markPriceKlines' };
  }
  if (olayMs === null || olayMs > simdiMs || sirada < olayMs) return { girdi, eksikMs: null, fundingBekliyorMs: null };

  const kayitlar = await k.fundingKayitlari(sembol, olayMs, simdiMs);
  if (!kayitlar) return { girdi, eksikMs: olayMs, fundingBekliyorMs: null, eksikKaynak: 'fundingRate' };
  const i = kayitlar.findIndex((x) => x.anMs === olayMs);
  if (i < 0) {
    // İlan edilen anda kayıt yok ama sonrası var → aralık borsada değişmiş; uydurulmaz (deneme, sonra VOID).
    if (kayitlar.some((x) => x.anMs > olayMs)) return { girdi, eksikMs: olayMs, fundingBekliyorMs: null, eksikKaynak: 'fundingRate' };
    return { girdi, eksikMs: null, fundingBekliyorMs: olayMs, eksikKaynak: 'fundingRate' };
  }
  let sonraki: number | null = kayitlar[i + 1]?.anMs ?? null;
  if (sonraki === null) {
    const m = await k.mark(sembol);
    if (!m || !(m.sonrakiFundingMs > olayMs)) return { girdi, eksikMs: olayMs, fundingBekliyorMs: null, eksikKaynak: 'premiumIndex' };
    sonraki = m.sonrakiFundingMs;
  }
  girdi.push(fundingOlayi(kayitlar[i]!, sonraki));
  const ust2 = Math.min(sonHazir, sonraki - DK);
  if (olayMs <= ust2) {
    const r = await kapanmisMumlar(k.markMumlari, sembol, '1m', olayMs, ust2, simdiMs);
    girdi.push(...r.mumlar);
    if (r.eksikMs !== null) return { girdi, eksikMs: r.eksikMs, fundingBekliyorMs: null, eksikKaynak: 'markPriceKlines' };
  }
  return { girdi, eksikMs: null, fundingBekliyorMs: null };
}

/**
 * Karar anının mark aralığı: `basMs`ten (turun işlenmemiş ilk dakikası) şimdiye
 * dek açılmış 1m mark mumlarının en yükseği/düşüğü — kapanmış son mumdan sonra
 * çizgiye değip dönen mark görünür olsun (karar ondan önce tasfiyeyi işler).
 *
 * Veri kuralı (S-P08 mark, 2026-11-02): `basMs` ile şimdiki dakika arasındaki
 * KAPANMIŞ dakikaların her biri boşluksuz gelmeli — biri yoksa null (409
 * `MARK_MUMU_YOK`). Şimdiki (AÇIK) dakikanın mumu ise varsa katılır, yoksa
 * aralık onsuz kurulur: `markPriceKlines` açık mumu dakika başından ~10–16 sn
 * sonra verir (ölçüldü 2026-11-02, BTCUSDT, 1 sn arayla: +0.7…+8.5 sn yok,
 * +16.4 sn bir kez daha yok) ve o dakikanın şimdiye dek tetiği karar anında
 * zaten CANLI mark'tır (`canli.mark.fiyat`, `mark-canli` — kalıp ayrıca ölçer).
 * Kaynak cevap vermezse null.
 */
export async function markAraligi(k: PerpKaynagi, sembol: string, basMs: number, simdiMs: number): Promise<MarkAraligi | null> {
  if (basMs > simdiMs) return { basMs, high: -Infinity, low: Infinity, mumlar: [] };
  const n = Math.floor((simdiMs - basMs) / DK) + 1;
  if (n > 3) return null; // karar öncesi işleme kapanmış mumları zaten verdi; daha uzun aralık = eksik kayıt
  const r = await k.markMumlari.getir(sembol, '1m', basMs, n);
  if (!r) return null;
  const m = r.filter((x) => x.openTime >= basMs && x.openTime <= simdiMs);
  for (let i = 0; i < n - 1; i++) if (m[i]?.openTime !== basMs + i * DK) return null; // kapanmış dakika eksik
  const v = m.slice(0, n - 1).concat(m[n - 1]?.openTime === basMs + (n - 1) * DK ? [m[n - 1]!] : []);
  if (v.length === 0) return { basMs, high: -Infinity, low: Infinity, mumlar: [] };
  return { basMs, high: Math.max(...v.map((x) => x.high)), low: Math.min(...v.map((x) => x.low)), mumlar: v.map((x) => x.openTime) };
}

/** Hattın P08-perp kaynağı (worker): `perpGirdisi` + verilen (varsayılan Binance) perp kaynağı. */
export function perpHatKaynagi(k: PerpKaynagi = binancePerpKaynagi()): PerpHatKaynagi {
  return { girdi: (sembol, siradakiMs, olayMs, simdiMs) => perpGirdisi(k, sembol, siradakiMs, olayMs, simdiMs) };
}

// ─── P15 · son-işlem perp mumu (`usdm-perp-islem`, S-P15-M) ─────────────────

/**
 * P15-PLAN d1 §3 ders 10 (E1) · §4 S2: P15'in fiyatı ve mumu perp SON İŞLEM
 * (`fapi/v1/klines`) — mark DEĞİL (mark P08'in tasfiye kuralıdır). Satır biçimi
 * spot klines ile aynı (`binanceSatiri`: OHLCV + `closeTime` denetimi). Paylaşılan
 * `Mum` tipi genişletilmez (CH ortak, d1 K3).
 */
export function perpIslemMumKaynagi(b: PerpButceOrtami = varsayilanButce()): MumKaynagi {
  return binanceMumKaynagi(`${PERP_REST}/klines`, { ...b, tavan: P15_FAPI_TAVANI, ne: 'p15-klines' }); // X50 · N4
}

/** Açık perp mumunun alıcı taker payı (P15 d1 K3; yalnız gösterim, puana girmez). */
export interface TakerPayi {
  /** Okunan mumun açılışı (kırılım mumu). */
  acilisMs: number;
  /** Alıcı taker baz hacmi (satır [9]). */
  alici: number;
  /** Baz hacim (satır [5]). */
  hacim: number;
  /** alici ÷ hacim (0…1). */
  pay: number;
}

/**
 * Klines satırı → taker payı: `[0]` açılış `acilisMs`e eşit olmalı; `[5]` (v) > 0 ve `[9]` (V) 0…v
 * arasında sonlu olmalı. Değilse null («—»; v = 0 bölünmez, uydurma pay yok).
 */
export function takerPayiSatiri(satir: unknown, acilisMs: number): TakerPayi | null {
  if (!Array.isArray(satir) || satir.length < 10) return null;
  const ac = sayi(satir[0]), hacim = sayi(satir[5]), alici = sayi(satir[9]);
  if (ac !== acilisMs || !Number.isFinite(hacim) || !Number.isFinite(alici)) return null;
  if (!(hacim > 0) || alici < 0 || alici > hacim) return null;
  return { acilisMs, alici, hacim, pay: alici / hacim };
}

/**
 * Kırılım mumunun (açılışı `acilisMs`) okuma anına dek alıcı taker payı: `klines?limit=1&startTime=acilisMs`
 * satırının `[9] ÷ [5]` (d1 K3: «kırılım mumu, şu ana dek»). Ağ hatası / bozuk / v = 0 → null.
 */
export async function perpTakerPayi(sembol: string, aralik: string, acilisMs: number, b: PerpButceOrtami = varsayilanButce()): Promise<TakerPayi | null> {
  try {
    const d = await al(b, P15_FAPI_TAVANI, 'klines', { symbol: sembol, interval: aralik, startTime: acilisMs, limit: 1 });
    return Array.isArray(d) ? takerPayiSatiri(d[0], acilisMs) : null;
  } catch (error) {
    logger.warn('sk.train.perp_taker_failed', { sembol, aralik, acilisMs, error: String((error as Error)?.message ?? error) });
    return null;
  }
}
