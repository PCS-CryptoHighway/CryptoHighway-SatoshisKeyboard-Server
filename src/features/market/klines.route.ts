/**
 * `GET /market/klines?symbol&interval&limit[&startTime]` — `app.ts`te `/market`
 * altında, `marketRouter`ın hemen ardından mount edilir (kimlik öncesi,
 * `/market/chart` gibi). SK şemsiyesi (`SK_BOOTSTRAP_ENABLED`) kapalıyken
 * **404**: kapalı 2.0 yüzeyi var olmaz (sk.service). 1.3 yolları değişmez.
 */
import { NextFunction, Request, Response, Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import { skAcikMi } from '../sk/sk.service';
import { klinesIstekSemasi, klinesSorguSemasi } from './klines.schema';
import { getKlines } from './klines.service';

const router = Router();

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
 *       400: { description: Geçersiz sorgu (kapsam dışı sembol, bilinmeyen aralık, limit, startTime) }
 *       404: { description: SK_BOOTSTRAP_ENABLED kapalı (kapalı doğar) }
 *       503: { description: KLINES_OFFLINE — kaynak cevap vermedi; veri uydurulmaz }
 */
router.get(
  '/klines',
  async (_req: Request, res: Response, next: NextFunction) => {
    if (!(await skAcikMi())) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    next();
  },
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

export default router;
