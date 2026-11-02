/**
 * `GET /market/mark-klines` — USDⓈ-M perp **mark price** mum geçmişi (S-P08g · P08-PLAN §4 S3).
 *
 * Kaynak sunucu içi P08 hattıyla aynı: Binance `fapi/v1/markPriceKlines`
 * (`perp.kaynak.ts` › `markMumlari`; anahtarsız kamu verisi). Satır biçimi
 * spot klines ile aynı (`mumaCevir`); mark mumunda hacim yoktur → 0. Son satır
 * süren saatin mumudur (spot uçla aynı); canlı nokta istemcide
 * `gorunurDurum.markFiyat`tan gelir, spot WS'ten değil.
 *
 * ═══ ÖNBELLEK ════════════════════════════════════════════════════════════
 * Redis TTL = aralığın yarısı (`klinesTtlSaniye`, spot uçla aynı kural); anahtar
 * spot uçtan ayrı (`market:mark-klines:` öneki). Redis yumuşak bağımlılıktır.
 *
 * ═══ AĞIRLIK BÜTÇESİ ═════════════════════════════════════════════════════
 * Binance USDⓈ-M IP sınırı 2400 ağırlık/dk ve bu IP'yi sunucunun kendi perp
 * hattı (dolum, tasfiye mumu, funding) da harcar. İstemciye açık bu uç dakikada
 * IP toplamı `FAPI_AGIRLIK_TAVANI`nı geçecekse kaynağa GİTMEZ → OFFLINE (sunucu
 * içi hat payını korur). Sayaç borsanın kendi `x-mbx-used-weight-1m` başlığıyla
 * düzeltilir (IP geneli; ölçüm 2026-11-01 23:42Z: limit 1→1 · 499→2 · 1000→5 ·
 * 1500→10). 429/418 → `Retry-After` süresince kaynağa gidilmez.
 *
 * ═══ UYDURMA YOK ═════════════════════════════════════════════════════════
 * Kaynak cevap vermez, gövde bozuk, bütçe dolu ya da bekleme sürüyorsa `null`
 * → 503 MARK_KLINES_OFFLINE. Hata önbelleğe yazılmaz; cevap kendi şemasından
 * (`markKlinesCevapSemasi`) geçmeden dönmez.
 */
import axios, { AxiosError } from 'axios';

import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { klinesTtlSaniye, mumaCevir, type Mum } from './klines.service';
import { markKlinesCevapSemasi, type MarkKlinesCevabi, type MarkKlinesSorgusu } from './mark-klines.schema';

/** `perp.kaynak.ts` › `PERP_REST` + `/markPriceKlines` (test birebir eşitliği ölçer; market → sk-train bağımlılığı yok). */
export const MARK_KLINES_KAYNAK_URL = 'https://fapi.binance.com/fapi/v1/markPriceKlines';
/** IP toplamı bu ağırlığı geçecekse uç kaynağa gitmez (2400'ün yarısı: sunucu içi perp hattına pay). */
export const FAPI_AGIRLIK_TAVANI = 1200;
/** 429/418 cevabı `Retry-After` taşımazsa bekleme (sn). */
export const FAPI_BEKLEME_VARSAYILAN_SN = 60;
const DK = 60_000;
export const FAPI_BEKLE_ANAHTARI = 'market:fapi:bekle';
export const fapiAgirlikAnahtari = (simdiMs: number) => `market:fapi:agirlik:${Math.floor(simdiMs / DK)}`;
export const markKlinesOnbellekAnahtari = (q: MarkKlinesSorgusu) => `market:mark-klines:${q.symbol}:${q.interval}:${q.limit}`;

/** Binance `markPriceKlines` istek ağırlığı (limit kademesi; belgeli tablo, ölçümle uyumlu). */
export function markKlinesAgirligi(limit: number): number {
  if (limit < 100) return 1;
  if (limit < 500) return 2;
  if (limit <= 1000) return 5;
  return 10;
}

export type MarkKlinesSonucu = { cevap: MarkKlinesCevabi } | { cevap: null; bekleSn?: number };

async function redisSayi(anahtar: string): Promise<number | null> {
  const v = await redisClient.get(anahtar);
  return v === null ? null : Number(v);
}

export async function getMarkKlines(q: MarkKlinesSorgusu, simdiMs: number = Date.now()): Promise<MarkKlinesSonucu> {
  const anahtar = markKlinesOnbellekAnahtari(q);
  try {
    const tutulan = await redisClient.get(anahtar);
    if (tutulan) return { cevap: JSON.parse(tutulan) as MarkKlinesCevabi };
  } catch (err) {
    logger.warn('market.mark_klines.cache.read_failed', { err: String(err) });
  }

  const agirlik = markKlinesAgirligi(q.limit);
  const sayac = fapiAgirlikAnahtari(simdiMs);
  let kullanilan = 0;
  try {
    const bekleBitis = await redisSayi(FAPI_BEKLE_ANAHTARI);
    if (bekleBitis !== null && bekleBitis > simdiMs) {
      logger.warn('market.mark_klines.backoff', { bekleMs: bekleBitis - simdiMs });
      return { cevap: null, bekleSn: Math.ceil((bekleBitis - simdiMs) / 1000) };
    }
    kullanilan = (await redisSayi(sayac)) ?? 0;
    if (kullanilan + agirlik > FAPI_AGIRLIK_TAVANI) {
      logger.warn('market.mark_klines.budget', { kullanilan, agirlik, tavan: FAPI_AGIRLIK_TAVANI });
      return { cevap: null, bekleSn: Math.ceil(((Math.floor(simdiMs / DK) + 1) * DK - simdiMs) / 1000) };
    }
  } catch (err) {
    // Yumuşak bağımlılık (önbellekle aynı): Redis yoksa bütçe sayılamaz, istek borsanın kendi sınırına kalır.
    logger.warn('market.mark_klines.budget_read_failed', { err: String(err) });
  }

  let govde: unknown;
  let borsaAgirligi: number | null = null;
  try {
    const { data, headers } = await axios.get(MARK_KLINES_KAYNAK_URL, {
      params: { symbol: `${q.symbol}USDT`, interval: q.interval, limit: q.limit },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 10_000,
    });
    govde = data;
    const b = Number((headers as Record<string, unknown> | undefined)?.['x-mbx-used-weight-1m']);
    borsaAgirligi = Number.isFinite(b) ? b : null;
  } catch (err) {
    const durum = (err as AxiosError)?.response?.status;
    if (durum === 429 || durum === 418) {
      const ra = Number((err as AxiosError).response?.headers?.['retry-after']);
      const sn = Number.isFinite(ra) && ra > 0 ? ra : FAPI_BEKLEME_VARSAYILAN_SN;
      try {
        await redisClient.setEx(FAPI_BEKLE_ANAHTARI, sn, String(simdiMs + sn * 1000));
      } catch (e) {
        logger.warn('market.mark_klines.backoff_write_failed', { err: String(e) });
      }
      logger.warn('market.mark_klines.rate_limited', { durum, sn });
      return { cevap: null, bekleSn: sn };
    }
    logger.warn('market.mark_klines.fetch_failed', { symbol: q.symbol, interval: q.interval, error: String((err as Error)?.message ?? err) });
    return { cevap: null };
  }
  try {
    await redisClient.setEx(sayac, 61, String(Math.max(kullanilan + agirlik, borsaAgirligi ?? 0)));
  } catch (err) {
    logger.warn('market.mark_klines.budget_write_failed', { err: String(err) });
  }

  if (!Array.isArray(govde) || govde.length === 0) {
    logger.warn('market.mark_klines.empty_or_malformed', { symbol: q.symbol, interval: q.interval });
    return { cevap: null };
  }
  const mumlar = govde.map(mumaCevir);
  if (mumlar.some((m) => m === null)) {
    logger.warn('market.mark_klines.malformed_row', { symbol: q.symbol, interval: q.interval });
    return { cevap: null };
  }
  const aday = { symbol: q.symbol, interval: q.interval, source: 'binance-usdm-mark', candles: (mumlar as Mum[]).map((m) => ({ ...m, volume: 0 })) };
  const s = markKlinesCevapSemasi.safeParse(aday);
  if (!s.success) {
    logger.warn('market.mark_klines.schema_failed', { symbol: q.symbol, interval: q.interval, issue: s.error.issues[0]?.message });
    return { cevap: null };
  }
  try {
    await redisClient.setEx(anahtar, klinesTtlSaniye(q.interval), JSON.stringify(s.data));
  } catch (err) {
    logger.warn('market.mark_klines.cache.write_failed', { err: String(err) });
  }
  return { cevap: s.data };
}
