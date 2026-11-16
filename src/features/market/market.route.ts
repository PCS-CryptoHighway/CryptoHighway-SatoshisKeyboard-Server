import { Router } from 'express';
import {
  getPricesHandler,
  getChartHandler,
  getTickersHandler,
  getCoinInfoHandler,
} from './market.controller';

const router = Router();

// GET /market/prices — anlık fiyatlar
/**
 * @openapi
 * /market/prices:
 *   get:
 *     summary: Anlık fiyatlar (BTC · ETH · SOL · PAXG · JUP) — Redis'ten anlık görüntü
 *     description: >
 *       BTC · ETH · SOL · PAXG `proxy:price:*`tan okunur (60 sn TTL, zaman damgası
 *       YOK; tazelikleri bu uçtan ölçülemez). JUP Binance tik kümesinden
 *       (`market:ticks:JUP:1s`) coin başına tazelik eşiğiyle okunur (Kasa ile
 *       aynı okuyucu). Yalnız fiyatı olan sembol döner; hiçbiri yoksa `data` boş
 *       nesnedir, fiyat uydurulmaz. Canlı akış WebSocket `market:price_update`.
 *       X226 (add-only): `olcum` — ilan edilen her coin Binance tik kümesinden coin
 *       başına eşikle; `price` tik fiyatı, `asOf` tikin anı (ms), `tazeMs` coinin
 *       tazelik eşiği. Tik yoksa ya da eşikten eskiyse coin `olcum`da yoktur
 *       (OFFLINE); `data` aynen kalır.
 *     tags: [Market]
 *     security: []
 *     responses:
 *       200:
 *         description: Sembol → USD fiyatı (+ coin başına ölçüm)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   additionalProperties: { type: number }
 *                   example: { BTC: 64000.5, ETH: 3100.2, SOL: 145.7, JUP: 0.52 }
 *                 olcum:
 *                   type: object
 *                   additionalProperties:
 *                     type: object
 *                     properties:
 *                       price: { type: number }
 *                       asOf: { type: integer, description: Tikin anı (ms) }
 *                       tazeMs: { type: integer, description: Coinin tazelik eşiği (ms) }
 *                   example: { BTC: { price: 64001.2, asOf: 1793836800500, tazeMs: 5000 } }
 */
router.get('/prices', getPricesHandler);

// GET /market/chart?symbol=BTC&interval=1D — fiyat grafiği
/**
 * @openapi
 * /market/chart:
 *   get:
 *     summary: Fiyat grafiği — [zaman ms, fiyat] çiftleri
 *     description: >
 *       `1s` · `1m` · `1h` Redis tik geçmişinden; `1D` · `7D` · `1M` · `3M` · `1Y` · `ALL`
 *       CoinGecko'dan (en çok 365 gün). `interval` büyük/küçük harfe duyarlı
 *       (`1m` dakika, `1M` ay). Veri yoksa boş dizi.
 *     tags: [Market]
 *     security: []
 *     parameters:
 *       - in: query
 *         name: symbol
 *         schema: { type: string, default: BTC }
 *       - in: query
 *         name: interval
 *         schema: { type: string, default: 1D, enum: ['1s', '1m', '1h', '1D', '7D', '1M', '3M', '1Y', 'ALL'] }
 *     responses:
 *       200:
 *         description: Zaman sıralı noktalar
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: array
 *                     minItems: 2
 *                     maxItems: 2
 *                     items: { type: number }
 */
router.get('/chart', getChartHandler);

// GET /market/tickers — 24h stats
/**
 * @openapi
 * /market/tickers:
 *   get:
 *     summary: 24 saatlik istatistikler (CoinGecko, önbellekli; açılış Binance)
 *     description: Kaynaktan okunamazsa boş dizi döner; sayı uydurulmaz.
 *     tags: [Market]
 *     security: []
 *     responses:
 *       200:
 *         description: Coin başına 24 saat özeti
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       symbol: { type: string }
 *                       name: { type: string }
 *                       image: { type: string }
 *                       currentPrice: { type: number }
 *                       high24h: { type: number }
 *                       low24h: { type: number }
 *                       priceChange24h: { type: number }
 *                       priceChangePercentage24h: { type: number }
 *                       priceChangePercentage1h: { type: number, nullable: true }
 *                       priceChangePercentage7d: { type: number, nullable: true }
 *                       totalVolume: { type: number }
 *                       marketCap: { type: number }
 *                       open24h:
 *                         type: number
 *                         description: "K163 ekleme — Binance spot ticker/24hr openPrice (kayan 24 saat penceresinin açılışı). Coin Binance canlı akışında yoksa ya da Binance okunamadıysa alan YOK."
 *                       open24hAt:
 *                         type: integer
 *                         description: "K163 ekleme — Binance openTime (ms, epoch); open24h ile birlikte var ya da yok."
 */
router.get('/tickers', getTickersHandler);

// GET /market/coins/:symbol — coin bilgisi
/**
 * @openapi
 * /market/coins/{symbol}:
 *   get:
 *     summary: Coin açıklaması ve bağlantıları (CoinGecko, 1 saat önbellek)
 *     tags: [Market]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: symbol
 *         required: true
 *         schema: { type: string, example: BTC }
 *     responses:
 *       200:
 *         description: Coin bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     symbol: { type: string }
 *                     name: { type: string }
 *                     description: { type: string }
 *                     image: { type: string }
 *                     links:
 *                       type: object
 *                       properties:
 *                         homepage: { type: string }
 *                         twitter: { type: string }
 *                         reddit: { type: string }
 *       404:
 *         description: "Sembol desteklenmiyor ya da kaynaktan okunamadı (gövde: error = 'Coin not found')"
 */
router.get('/coins/:symbol', getCoinInfoHandler);

export default router;
