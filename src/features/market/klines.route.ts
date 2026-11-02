/**
 * `GET /market/klines?symbol&interval&limit[&startTime]` + `GET /market/mark-klines?symbol&interval&limit`
 * (S-P08g, perp mark mumu) — `app.ts`te `/market`
 * altında, `marketRouter`ın hemen ardından mount edilir (kimlik öncesi,
 * `/market/chart` gibi). SK şemsiyesi (`SK_BOOTSTRAP_ENABLED`) kapalıyken
 * **404**: kapalı 2.0 yüzeyi var olmaz (sk.service). 1.3 yolları değişmez.
 */
import { NextFunction, Request, Response, Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import { skAcikMi } from '../sk/sk.service';
import { klinesIstekSemasi, klinesSorguSemasi } from './klines.schema';
import { getKlines } from './klines.service';
import { markKlinesIstekSemasi, markKlinesSorguSemasi } from './mark-klines.schema';
import { getMarkKlines } from './mark-klines.service';

const router = Router();

/** Kapalı 2.0 yüzeyi var olmaz (SK şemsiyesi kapalı → 404). */
const skKapisi = async (_req: Request, res: Response, next: NextFunction) => {
  if (!(await skAcikMi())) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  next();
};

/**
 * @openapi
 * /market/klines:
 *   get:
 *     tags: [Market]
 *     summary: Mum geçmişi (Binance spot; Redis TTL = aralık/2) — SK şemsiyesi arkasında
 *     parameters:
 *       - { in: query, name: symbol, required: true, schema: { type: string, example: BTC } }
 *       - { in: query, name: interval, schema: { type: string, default: 1m } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 1000, default: 500 } }
 *       - { in: query, name: startTime, description: "İsteğe bağlı başlangıç (ms, Binance startTime; önbellek anahtarına girer)", schema: { type: integer, minimum: 0 } }
 *     responses:
 *       200: { description: "{ data: { symbol, interval, source, candles[] } }" }
 *       400: { description: "Geçersiz sorgu (kapsam dışı sembol, bilinmeyen aralık, limit, startTime)" }
 *       404: { description: SK_BOOTSTRAP_ENABLED kapalı (kapalı doğar) }
 *       503: { description: KLINES_OFFLINE — kaynak cevap vermedi; veri uydurulmaz }
 */
router.get(
  '/klines',
  skKapisi,
  validator(klinesIstekSemasi),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // `validator` yalnız doğrular, geri yazmaz — varsayılanlar burada okunur.
      const sorgu = klinesSorguSemasi.parse(req.query);
      const cevap = await getKlines(sorgu);
      if (!cevap) {
        res.status(503).json({ error: 'Price history unavailable', code: 'KLINES_OFFLINE' });
        return;
      }
      res.json({ data: cevap });
    } catch (error) {
      next(error);
    }
  },
);

/**
 * @openapi
 * /market/mark-klines:
 *   get:
 *     tags: [Market]
 *     summary: USDⓈ-M perp mark price mum geçmişi (P08 grafiği; Redis TTL = aralık/2; Binance ağırlık bütçesi) — SK şemsiyesi arkasında
 *     parameters:
 *       - { in: query, name: symbol, required: true, schema: { type: string, enum: [BTC] } }
 *       - { in: query, name: interval, schema: { type: string, default: 1h } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 1000, default: 60 } }
 *     responses:
 *       200: { description: "{ data: { symbol, interval, source: 'binance-usdm-mark', candles[] (volume 0) } }. Son mum süren saattir (closeTime gelecekte): kapanmış değildir, close'u canlı fiyat sayılmaz — canlı nokta gorunurDurum.markFiyat'tan; önbellek isabetinde ≤ aralık/2 eski olabilir." }
 *       400: { description: "Geçersiz sorgu (perp kapsamı dışı sembol, bilinmeyen aralık, limit)" }
 *       404: { description: SK_BOOTSTRAP_ENABLED kapalı (kapalı doğar) }
 *       503: { description: "MARK_KLINES_OFFLINE — kaynak cevap vermedi, ağırlık bütçesi dolu ya da borsa beklemesi (Retry-After); veri uydurulmaz" }
 */
router.get(
  '/mark-klines',
  skKapisi,
  validator(markKlinesIstekSemasi),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sonuc = await getMarkKlines(markKlinesSorguSemasi.parse(req.query));
      if (!sonuc.cevap) {
        if (sonuc.bekleSn !== undefined) res.set('Retry-After', String(sonuc.bekleSn));
        res.status(503).json({ error: 'Mark price history unavailable', code: 'MARK_KLINES_OFFLINE' });
        return;
      }
      res.json({ data: sonuc.cevap });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
