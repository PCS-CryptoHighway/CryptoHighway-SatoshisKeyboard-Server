/**
 * `GET /market/klines` — mum geçmişi (M6 · S-web-2, WEB-MIMARI-NOTU §4).
 *
 * Web ikizi bugün mumları doğrudan Binance'ten çekiyor; fiyat yalnız
 * sunucudan gelecek (CSP'den Binance alanları çıkar). Kaynak aynı:
 * Binance spot public klines (`data-api.binance.vision`, anahtarsız).
 *
 * ═══ ÖNBELLEK ════════════════════════════════════════════════════════════
 * Redis TTL = aralığın YARISI (arşiv Ek B-1 D). Redis yumuşak bağımlılıktır:
 * okunamazsa/yazılamazsa uç yine kaynağa gider.
 *
 * ═══ UYDURMA YOK ═════════════════════════════════════════════════════════
 * Kaynak cevap vermezse ya da gövde beklenen biçimde değilse `null` döner →
 * uç **503 KLINES_OFFLINE**. Boş dizi başarının şekli değildir; hata
 * önbelleğe yazılmaz.
 */
import axios from 'axios';

import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { KLINE_ARALIK_MS, KlinesSorgusu } from './klines.schema';

export const KLINES_KAYNAK_URL = 'https://data-api.binance.vision/api/v3/klines';

export interface Mum {
  /** Açılış zamanı, epoch ms. */
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Kapanış zamanı, epoch ms (Binance: sonraki açılış − 1). */
  closeTime: number;
}

export interface KlinesCevabi {
  symbol: string;
  interval: KlinesSorgusu['interval'];
  source: 'binance';
  candles: Mum[];
}

/** `startTime` yokken anahtar eskisiyle birebir; varken ayrı anahtar (aynı limit, farklı pencere karışmaz). */
export const klinesOnbellekAnahtari = (q: KlinesSorgusu) =>
  `market:klines:${q.symbol}:${q.interval}:${q.limit}${q.startTime === undefined ? '' : `:s${q.startTime}`}`;

/** Redis TTL (saniye) = aralık / 2, en az 1. */
export const klinesTtlSaniye = (interval: KlinesSorgusu['interval']) =>
  Math.max(1, Math.floor(KLINE_ARALIK_MS[interval] / 2 / 1000));

const sayi = (v: unknown): number => (typeof v === 'number' ? v : Number(v));

/** Binance satırı → Mum. Biçim bozuksa `null` (tek bozuk satır = bozuk gövde). */
export function mumaCevir(satir: unknown): Mum | null {
  if (!Array.isArray(satir) || satir.length < 7) return null;
  const mum: Mum = {
    openTime: sayi(satir[0]),
    open: sayi(satir[1]),
    high: sayi(satir[2]),
    low: sayi(satir[3]),
    close: sayi(satir[4]),
    volume: sayi(satir[5]),
    closeTime: sayi(satir[6]),
  };
  return Object.values(mum).every(Number.isFinite) ? mum : null;
}

export async function getKlines(q: KlinesSorgusu): Promise<KlinesCevabi | null> {
  const anahtar = klinesOnbellekAnahtari(q);
  try {
    const tutulan = await redisClient.get(anahtar);
    if (tutulan) return JSON.parse(tutulan) as KlinesCevabi;
  } catch (err) {
    logger.warn('market.klines.cache.read_failed', { err: String(err) });
  }

  let govde: unknown;
  try {
    const { data } = await axios.get(KLINES_KAYNAK_URL, {
      params: { symbol: `${q.symbol}USDT`, interval: q.interval, limit: q.limit, ...(q.startTime === undefined ? {} : { startTime: q.startTime }) },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 10_000,
    });
    govde = data;
  } catch (err) {
    logger.warn('market.klines.fetch_failed', {
      symbol: q.symbol,
      interval: q.interval,
      error: String((err as Error)?.message ?? err),
    });
    return null;
  }

  if (!Array.isArray(govde) || govde.length === 0) {
    logger.warn('market.klines.empty_or_malformed', { symbol: q.symbol, interval: q.interval });
    return null;
  }
  const mumlar = govde.map(mumaCevir);
  if (mumlar.some((m) => m === null)) {
    logger.warn('market.klines.malformed_row', { symbol: q.symbol, interval: q.interval });
    return null;
  }

  const cevap: KlinesCevabi = {
    symbol: q.symbol,
    interval: q.interval,
    source: 'binance',
    candles: mumlar as Mum[],
  };
  try {
    await redisClient.setEx(anahtar, klinesTtlSaniye(q.interval), JSON.stringify(cevap));
  } catch (err) {
    logger.warn('market.klines.cache.write_failed', { err: String(err) });
  }
  return cevap;
}
