/**
 * TRAIN · P15 PERP OKUMA BÜTÇESİ — S-P15-M2 (DENETIM-INIS-SP15-2 Ş2 · N3; orkestra KARAR 2026-11-06)
 *
 * Kusur (denetim ölçümü): P15 canlı fiyatı `aggTrades?limit=1` ile okunuyordu — ağırlık **20**. Sunucu işi her tikte
 * (1 sn) 3 sembol → 3600/dk > USDⓈ-M IP sınırı 2400/dk → 429, ardından 418 IP yasağı (P08 perp hattı ve
 * `mark-klines` de düşer). `bekleme` her GET'te memosuz +60.
 *
 * Çözüm (ölçüldü 2026-11-07, kamu ucu, `x-mbx-used-weight-1m`):
 *  · Fiyat: `fapi/v2/ticker/price` SEMBOLSÜZ tek istek, ağırlık **2** (tek sembol 1; `aggTrades` 20). `time` alanı
 *    son işlemin zamanıdır — aynı anda okunan `aggTrades` son satırıyla fiyat ve `T` birebir (75871.20 · 1793998886506).
 *  · Ortak bellek: sonuç Redis'te `P15_FIYAT_MEMO_MS` (1 sn) tutulur → API süreci (bekleme · önizleme · karar ·
 *    kopuş taraması) ve worker (sunucu işi) AYNI okumayı paylaşır; süreç içinde aynı anda gelen istekler tek isteğe
 *    birleşir. Taker payı (`klines?limit=1`, ağırlık 1) `P15_TAKER_MEMO_MS` (3 sn) bellekli.
 *  · Bütçe: var olan IP sayacı (`mark-klines.service` › `fapiAgirlikAnahtari` + `FAPI_BEKLE_ANAHTARI`). Sayaç
 *    `P15_FAPI_TAVANI`nı geçecekse ya da 429/418 beklemesi sürüyorsa kaynağa GİDİLMEZ → null (dürüst OFFLINE,
 *    KARAR 97); sayaç borsanın kendi başlığıyla düzeltilir; 429/418 → `Retry-After` beklemesi yazılır.
 *  · Yük (test, gerçek ağırlıklarla): P15 açıkken dakikada fiyat 60 × 2 = 120 + taker ≤ 3 sembol × 20 × 1 = 60
 *    → **≤ 180/dk = IP bütçesinin %7,5'i** (hedef ≤ %10).
 *
 * Redis yumuşak bağımlılık: okunamazsa süreç içi bellek kullanılır (yük yine sembol başına ≤ 1/sn/süreç).
 */
import axios from 'axios';

import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { FAPI_BEKLEME_VARSAYILAN_SN, FAPI_BEKLE_ANAHTARI, fapiAgirlikAnahtari } from '../market/mark-klines.service';
import { BINANCE_AJANI } from './binance.ajani';
import { takerPayiSatiri, type TakerPayi } from './perp.kaynak';

export const PERP_FIYAT_URL = 'https://fapi.binance.com/fapi/v2/ticker/price';
export const PERP_KLINES_URL = 'https://fapi.binance.com/fapi/v1/klines';
/** Sembolsüz `ticker/price` ağırlığı (ölçüldü 2026-11-07: 1 → 3). */
export const PERP_FIYAT_AGIRLIGI = 2;
/** `klines?limit=1` ağırlığı (denetim ölçümü). */
export const PERP_KLINES_AGIRLIGI = 1;
export const P15_FIYAT_MEMO_MS = 1000;
export const P15_TAKER_MEMO_MS = 3000;
/** IP 2400/dk; 400 P08 perp hattına ve `mark-klines`'a pay (onların kendi tavanı 1200). */
export const P15_FAPI_TAVANI = 2000;
export const P15_FIYAT_ANAHTARI = 'sk:p15:perp-fiyat';
/**
 * DENETIM-INIS-SP15-M2 N2: P15 dolum/canlı kaynak öneki — değer borsanın SON İŞLEM ZAMANI (ms). P08'in
 * `perp-son-islem:<aggTrade kimliği>` önekinden ayrı (iki anlam tek önekte yanlış eşleşme doğururdu; `tasfiye.canliAcilisMi`).
 */
export const P15_KAYNAK_ONEKI = 'perp-son-islem-t:';
export const p15TakerAnahtari = (sembol: string, aralik: string, acilisMs: number) => `sk:p15:taker:${sembol}:${aralik}:${acilisMs}`;

const DK = 60_000;

export interface PerpFiyati {
  fiyat: number;
  /** Borsanın son işlem zamanı (`time`). */
  zamanMs: number;
}

type Redisimsi = Pick<typeof redisClient, 'get' | 'set'>;
export interface P15PerpOrtami {
  redis: Redisimsi;
  getir(url: string, params: Record<string, string | number>): Promise<{ status: number; headers: unknown; data: unknown }>;
}

export function varsayilanP15PerpOrtami(): P15PerpOrtami {
  return {
    redis: redisClient,
    getir: (url, params) =>
      axios.get(url, { params, headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' }, httpsAgent: BINANCE_AJANI, timeout: 10_000, validateStatus: () => true }),
  };
}

const baslik = (h: unknown, ad: string): number => Number((h as Record<string, unknown> | undefined)?.[ad]);

/** Bütçe açık mı (bekleme yok ∧ sayaç + ağırlık ≤ tavan)? Redis okunamazsa true (borsanın kendi sınırına kalır). */
async function butceAcik(o: P15PerpOrtami, simdiMs: number, agirlik: number, ne: string): Promise<boolean> {
  try {
    const bekle = Number(await o.redis.get(FAPI_BEKLE_ANAHTARI));
    if (Number.isFinite(bekle) && bekle > simdiMs) {
      logger.warn('sk.train.p15_perp_backoff', { ne, bekleMs: bekle - simdiMs });
      return false;
    }
    const kullanilan = Number((await o.redis.get(fapiAgirlikAnahtari(simdiMs))) ?? 0);
    if (Number.isFinite(kullanilan) && kullanilan + agirlik > P15_FAPI_TAVANI) {
      logger.warn('sk.train.p15_perp_budget', { ne, kullanilan, agirlik, tavan: P15_FAPI_TAVANI });
      return false;
    }
  } catch (err) {
    logger.warn('sk.train.p15_perp_budget_read_failed', { err: String(err) });
  }
  return true;
}

/** İstek sonrası: sayaç = max(sayaç + ağırlık, borsa başlığı); 429/418 → bekleme. Hata yutulur. */
async function butceYaz(o: P15PerpOrtami, simdiMs: number, agirlik: number, cevap: { status: number; headers: unknown }): Promise<void> {
  try {
    const anahtar = fapiAgirlikAnahtari(simdiMs);
    const once = Number((await o.redis.get(anahtar)) ?? 0);
    const borsa = baslik(cevap.headers, 'x-mbx-used-weight-1m');
    const yeni = Math.max((Number.isFinite(once) ? once : 0) + agirlik, Number.isFinite(borsa) ? borsa : 0);
    await o.redis.set(anahtar, String(yeni), { PX: DK + 1000 });
    if (cevap.status === 429 || cevap.status === 418) {
      const ra = baslik(cevap.headers, 'retry-after');
      const sn = Number.isFinite(ra) && ra > 0 ? ra : FAPI_BEKLEME_VARSAYILAN_SN;
      await o.redis.set(FAPI_BEKLE_ANAHTARI, String(simdiMs + sn * 1000), { PX: sn * 1000 });
      logger.warn('sk.train.p15_perp_rate_limited', { durum: cevap.status, sn });
    }
  } catch (err) {
    logger.warn('sk.train.p15_perp_budget_write_failed', { err: String(err) });
  }
}

type FiyatTablosu = { alindiMs: number; fiyatlar: Record<string, PerpFiyati> };
const surecFiyat = new WeakMap<P15PerpOrtami, { tablo: FiyatTablosu | null; ucus: Promise<FiyatTablosu | null> | null }>();

function fiyatTablosu(data: unknown, alindiMs: number): FiyatTablosu | null {
  if (!Array.isArray(data)) return null;
  const fiyatlar: Record<string, PerpFiyati> = {};
  for (const r of data as Array<Record<string, unknown>>) {
    const fiyat = Number(r?.price), zamanMs = Number(r?.time);
    if (typeof r?.symbol === 'string' && fiyat > 0 && Number.isFinite(fiyat) && Number.isSafeInteger(zamanMs) && zamanMs > 0) fiyatlar[r.symbol] = { fiyat, zamanMs };
  }
  return Object.keys(fiyatlar).length ? { alindiMs, fiyatlar } : null;
}

/** Bütün perp son işlem fiyatları (tek istek, 1 sn ortak bellek). Okunamaz / bütçe dolu → null. */
export async function perpSonFiyatlari(simdiMs: number, o: P15PerpOrtami = varsayilanOrtam()): Promise<FiyatTablosu | null> {
  const s = surecFiyat.get(o) ?? { tablo: null, ucus: null };
  surecFiyat.set(o, s);
  if (s.tablo && simdiMs - s.tablo.alindiMs < P15_FIYAT_MEMO_MS && simdiMs >= s.tablo.alindiMs) return s.tablo;
  if (s.ucus) return s.ucus;
  s.ucus = (async () => {
    try {
      try {
        const ham = await o.redis.get(P15_FIYAT_ANAHTARI);
        const t = ham ? (JSON.parse(ham) as FiyatTablosu) : null;
        if (t && simdiMs - t.alindiMs < P15_FIYAT_MEMO_MS && simdiMs >= t.alindiMs) return (s.tablo = t);
      } catch (err) {
        logger.warn('sk.train.p15_perp_memo_read_failed', { err: String(err) });
      }
      if (!(await butceAcik(o, simdiMs, PERP_FIYAT_AGIRLIGI, 'fiyat'))) return null;
      let cevap: { status: number; headers: unknown; data: unknown };
      try {
        cevap = await o.getir(PERP_FIYAT_URL, {});
      } catch (err) {
        logger.warn('sk.train.p15_perp_price_failed', { error: String((err as Error)?.message ?? err) });
        return null;
      }
      await butceYaz(o, simdiMs, PERP_FIYAT_AGIRLIGI, cevap);
      if (cevap.status !== 200) return null;
      const t = fiyatTablosu(cevap.data, simdiMs);
      if (!t) return null;
      try {
        await o.redis.set(P15_FIYAT_ANAHTARI, JSON.stringify(t), { PX: P15_FIYAT_MEMO_MS });
      } catch (err) {
        logger.warn('sk.train.p15_perp_memo_write_failed', { err: String(err) });
      }
      return (s.tablo = t);
    } finally {
      s.ucus = null;
    }
  })();
  return s.ucus;
}

/** Bir sembolün perp son işlem fiyatı (ortak bellekten). */
export async function perpSonIslemFiyati(sembol: string, simdiMs: number, o: P15PerpOrtami = varsayilanOrtam()): Promise<PerpFiyati | null> {
  return (await perpSonFiyatlari(simdiMs, o))?.fiyatlar[sembol] ?? null;
}

const surecTaker = new WeakMap<P15PerpOrtami, Map<string, { anMs: number; p: Promise<TakerPayi | null> }>>();

/** Kırılım/açık mumun alıcı taker payı (`klines?limit=1`), 3 sn ortak bellek + bütçe. Okunamaz → null («—»). */
export async function perpTakerPayiBellekli(sembol: string, aralik: string, acilisMs: number, simdiMs: number, o: P15PerpOrtami = varsayilanOrtam()): Promise<TakerPayi | null> {
  const anahtar = p15TakerAnahtari(sembol, aralik, acilisMs);
  const surec = surecTaker.get(o) ?? new Map();
  surecTaker.set(o, surec);
  const m = surec.get(anahtar);
  if (m && simdiMs - m.anMs < P15_TAKER_MEMO_MS && simdiMs >= m.anMs) return m.p;
  const p = (async (): Promise<TakerPayi | null> => {
    try {
      const ham = await o.redis.get(anahtar);
      if (ham) {
        const t = JSON.parse(ham) as { anMs: number; pay: TakerPayi | null };
        if (simdiMs - t.anMs < P15_TAKER_MEMO_MS && simdiMs >= t.anMs) return t.pay;
      }
    } catch (err) {
      logger.warn('sk.train.p15_taker_memo_read_failed', { err: String(err) });
    }
    if (!(await butceAcik(o, simdiMs, PERP_KLINES_AGIRLIGI, 'taker'))) return null;
    let cevap: { status: number; headers: unknown; data: unknown };
    try {
      cevap = await o.getir(PERP_KLINES_URL, { symbol: sembol, interval: aralik, startTime: acilisMs, limit: 1 });
    } catch (err) {
      logger.warn('sk.train.perp_taker_failed', { sembol, aralik, acilisMs, error: String((err as Error)?.message ?? err) });
      return null;
    }
    await butceYaz(o, simdiMs, PERP_KLINES_AGIRLIGI, cevap);
    const pay = cevap.status === 200 && Array.isArray(cevap.data) ? takerPayiSatiri(cevap.data[0], acilisMs) : null;
    try {
      await o.redis.set(anahtar, JSON.stringify({ anMs: simdiMs, pay }), { PX: P15_TAKER_MEMO_MS });
    } catch (err) {
      logger.warn('sk.train.p15_taker_memo_write_failed', { err: String(err) });
    }
    return pay;
  })();
  surec.set(anahtar, { anMs: simdiMs, p });
  for (const [k, v] of surec) if (simdiMs - v.anMs > 60_000) surec.delete(k);
  return p;
}

let varsayilan: P15PerpOrtami | null = null;
function varsayilanOrtam(): P15PerpOrtami {
  return (varsayilan ??= varsayilanP15PerpOrtami());
}
