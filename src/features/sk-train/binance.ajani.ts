/**
 * TRAIN · Binance REST bağlantı ajanı — S-P07 B3 (2026-11-02)
 *
 * ÖLÇÜLDÜ (bu makine, 2026-11-02): `data-api.binance.vision` YENİ bağlantı (DNS + TLS) ≈ 2,3 sn, açık bağlantıda
 * istek ≈ 0,26 sn. Node'un varsayılan ajanı boştaki soketi 5 sn sonra kapatır → P07 tahmin önizlemesi (3 sn ritim,
 * önbellek ömrü 3 sn) aralık 5 sn'yi geçince her istekte el sıkışmayı yeniden öder (yerel API logu: p50 326 ms,
 * p90 2444 ms). Ortak ajan soketi 60 sn açık tutar: 6 sn ve 20 sn boşluktan sonra 267 / 364 ms (varsayılanla 2340 / 2349).
 * Derinlik (`derinlik.ts`) ve 24 saat özeti (`hacim24.ts`) aynı ajanı kullanır (aynı iki kaynak).
 * P09 tur hızı (2026-11-02): `POST /sefer/:id/tur` her statüde 2,4–3,3 sn (yerel API logu 9 örnek, biri 392 ms) — kilit
 * kapanmış mumları (`mum.service › binanceMumKaynagi`) varsayılan ajanla okuyordu: 0 / 3 sn arayla 271 ms, 6 / 12 / 20 sn
 * arayla 2379 / 2327 / 3084 ms. Mum kaynağı (spot + mark), aggTrades ve perp uçları da bu ajanla; bu ajanla 10 / 30 / 55 sn
 * arayla 288 / 355 / 297 ms, 90 sn arayla 2412 ms (ömür 60 sn) — o boşluğu önizleme memosu kapatır (`tur.service`).
 */
import https from 'https'

/** Boştaki soketin açık kalma süresi (ms). */
export const BINANCE_SOKET_OMRU_MS = 60_000

export const BINANCE_AJANI = new https.Agent({ keepAlive: true, maxSockets: 16, timeout: BINANCE_SOKET_OMRU_MS })
