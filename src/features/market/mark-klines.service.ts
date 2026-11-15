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
 * Redis TTL = aralığın yarısı (`klinesTtlSaniye`, spot uçla aynı kural), EN ÇOK
 * `MARK_KLINES_TTL_TAVANI_SN` (30 sn; X268: son mumun mark değeri en çok 30 sn
 * eski — 1 sa'te 30 dk eskiyordu). Spot kural dokunulmaz. Önbellek paylaşımlı:
 * 1h × 60 (ağırlık 1) anahtar başına ≤ 2 ağırlık/dk. Anahtar spot uçtan ayrı
 * (`market:mark-klines:` öneki). Redis yumuşak bağımlılıktır.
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
import { FAPI_AGIRLIK_TAVANI, fapiAyir, fapiCevapYaz } from './fapi.butce';
import { klinesTtlSaniye, mumaCevir, type Mum } from './klines.service';
import { markKlinesCevapSemasi, type MarkKlinesCevabi, type MarkKlinesSorgusu } from './mark-klines.schema';

/** `perp.kaynak.ts` › `PERP_REST` + `/markPriceKlines` (test birebir eşitliği ölçer; market → sk-train bağımlılığı yok). */
export const MARK_KLINES_KAYNAK_URL = 'https://fapi.binance.com/fapi/v1/markPriceKlines';
// X26: sayaç, bekleme ve atomik ayırma ortak modülde (`fapi.butce.ts`); adlar buradan da dışa verilir (eski içe aktarımlar aynı).
export { FAPI_BEKLEME_VARSAYILAN_SN, FAPI_BEKLE_ANAHTARI, fapiAgirlikAnahtari } from './fapi.butce';
/** IP toplamı bu ağırlığı geçecekse uç kaynağa gitmez (2400'ün yarısı: sunucu içi perp hattına pay). Değer `fapi.butce.ts`te. */
export { FAPI_AGIRLIK_TAVANI } from './fapi.butce';
/** X268: mark mumu önbelleğinin üst sınırı (sn); kısa aralıkta aralığın yarısı zaten daha küçükse o kalır. */
export const MARK_KLINES_TTL_TAVANI_SN = 30;
export const markKlinesOnbellekAnahtari = (q: MarkKlinesSorgusu) => `market:mark-klines:${q.symbol}:${q.interval}:${q.limit}`;

/** Binance `markPriceKlines` istek ağırlığı (limit kademesi; belgeli tablo, ölçümle uyumlu). */
export function markKlinesAgirligi(limit: number): number {
  if (limit < 100) return 1;
  if (limit < 500) return 2;
  if (limit <= 1000) return 5;
  return 10;
}

export type MarkKlinesSonucu = { cevap: MarkKlinesCevabi } | { cevap: null; bekleSn?: number };

export async function getMarkKlines(q: MarkKlinesSorgusu, simdiMs: number = Date.now()): Promise<MarkKlinesSonucu> {
  const anahtar = markKlinesOnbellekAnahtari(q);
  try {
    const tutulan = await redisClient.get(anahtar);
    if (tutulan) return { cevap: JSON.parse(tutulan) as MarkKlinesCevabi };
  } catch (err) {
    logger.warn('market.mark_klines.cache.read_failed', { err: String(err) });
  }

  const agirlik = markKlinesAgirligi(q.limit);
  // X26 (DENETIM-INIS-SP15-M2 N3): atomik ayırma — sayaç `INCRBY`; tavanı geçen ayırma geri alınır, kaynağa gidilmez.
  const ayir = await fapiAyir(redisClient, simdiMs, agirlik, FAPI_AGIRLIK_TAVANI, 'mark-klines');
  if (!ayir.tamam) return { cevap: null, bekleSn: Math.ceil(ayir.bekleMs / 1000) };

  let govde: unknown;
  try {
    const { data, headers, status } = await axios.get(MARK_KLINES_KAYNAK_URL, {
      params: { symbol: `${q.symbol}USDT`, interval: q.interval, limit: q.limit },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 10_000,
    });
    govde = data;
    await fapiCevapYaz(redisClient, simdiMs, { status, headers }, 'mark-klines');
  } catch (err) {
    const cevap = (err as AxiosError)?.response;
    const bekleSn = cevap ? await fapiCevapYaz(redisClient, simdiMs, { status: cevap.status, headers: cevap.headers }, 'mark-klines') : null;
    if (bekleSn !== null) return { cevap: null, bekleSn };
    logger.warn('market.mark_klines.fetch_failed', { symbol: q.symbol, interval: q.interval, error: String((err as Error)?.message ?? err) });
    return { cevap: null };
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
    await redisClient.setEx(anahtar, Math.min(klinesTtlSaniye(q.interval), MARK_KLINES_TTL_TAVANI_SN), JSON.stringify(s.data));
  } catch (err) {
    logger.warn('market.mark_klines.cache.write_failed', { err: String(err) });
  }
  return { cevap: s.data };
}
