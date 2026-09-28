/**
 * `/sk/events` — parimutuel olay piyasaları (M3-S4-B). Kural
 * `etkinlik.rules.ts`, yazma `etkinlik.service.ts`, fiyat `etkinlik.fiyat.ts`;
 * burası yalnız HTTP'ye çevirir. Kapı `sk.kimlikli.route.ts`teki TEK mount
 * satırıdır (`SK_EVENTS_ENABLED`, kapalı doğar → 404).
 */
import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';

import { validator } from '../../core/middlewares/validator';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { etkinlikFiyatKaynagi } from './etkinlik.fiyat';
import { ETKINLIK_MIKTARLARI, ETKINLIK_TARAFLARI } from './etkinlik.rules';
import { piyasaOku, piyasalariListele, pozisyonAl, pozisyonlarim, sonuclar } from './etkinlik.service';

export const etkinlikPozisyonSchema = z.object({
  body: z.object({
    side: z.enum(ETKINLIK_TARAFLARI, {
      required_error: 'side is required',
      invalid_type_error: 'side must be yes or no',
    }),
    stake: z
      .number({ required_error: 'stake is required', invalid_type_error: 'stake must be a number' })
      .refine((s) => ETKINLIK_MIKTARLARI.includes(s), { message: `stake must be one of ${ETKINLIK_MIKTARLARI.join(', ')}` }),
  }),
});

const kaynak = etkinlikFiyatKaynagi();

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

function sayi(q: unknown): number | undefined {
  const n = typeof q === 'string' ? Number(q) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function tarih(q: unknown): Date | undefined {
  if (typeof q !== 'string' || q === '') return undefined;
  const d = new Date(q);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, 'before must be an ISO date');
  return d;
}

const sar =
  (f: (req: AuthRequest, res: Response) => Promise<void>) => (req: AuthRequest, res: Response, next: NextFunction) =>
    f(req, res).catch(next);

const router = Router();

/**
 * @openapi
 * /sk/events:
 *   get:
 *     summary: Açık ve kilitli olay piyasaları (yalnız crypto-line) — havuz yalnız gerçek stake'lerden
 *     description: >
 *       Parimutuel: fiyat yok, oran var (odds = kazanırsa 1 $ ne döner). Piyasayı günlük cron
 *       canlı Binance fiyatından kurar; fiyat yoksa piyasa yoktur (boş liste dürüst boş hâldir).
 *       Spor/ekonomi olayları gerçek çözüm kaynağı bağlanmadan listelenmez.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ markets: [{ id, kind, symbol, pair, line, listPrice, listPriceAt, openAt, lockAt, resolvesAt, status, pools:{yes,no}, entries, odds:{yes,no}, live, price, resolvePrice, outcome, createdBy, sourceCodes }], stakes, defaultStake }" }
 *       404: { description: SK_EVENTS_ENABLED ya da SK_BOOTSTRAP_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get(
  '/',
  sar(async (req, res) => {
    res.json(await piyasalariListele(uidOf(req), kaynak));
  }),
);

/**
 * @openapi
 * /sk/events/positions:
 *   get:
 *     summary: Oyuncunun olay pozisyonları (yeniden eskiye, keyset before)
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 50 } }
 *       - { in: query, name: before, schema: { type: string, format: date-time } }
 *     responses:
 *       200: { description: "{ positions: [{ id, marketId, side, stake, buys, multiple, outcome, payout, profit, settledAt, market:{ symbol, line, lockAt, resolvesAt, status, resolvePrice, outcome } }], nextBefore }" }
 *       400: { description: before geçersiz }
 *       404: { description: Bayrak kapalı }
 */
router.get(
  '/positions',
  sar(async (req, res) => {
    res.json(await pozisyonlarim(uidOf(req), kaynak, { limit: sayi(req.query.limit), before: tarih(req.query.before) }));
  }),
);

/**
 * @openapi
 * /sk/events/results:
 *   get:
 *     summary: Çözülmüş olay piyasaları — yalnız gerçek çözümler (VOID dâhil, fiyat ölçülemediyse)
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 50 } }
 *     responses:
 *       200: { description: "{ results: [{ id, symbol, pair, line, resolvesAt, status, resolvePrice, resolvePriceAt, outcome, pools:{yes,no}, sourceCodes }] }" }
 *       404: { description: Bayrak kapalı }
 */
router.get(
  '/results',
  sar(async (req, res) => {
    res.json(await sonuclar(uidOf(req), kaynak, { limit: sayi(req.query.limit) }));
  }),
);

/**
 * @openapi
 * /sk/events/{id}:
 *   get:
 *     summary: Tek piyasa + oyuncunun bu piyasadaki pozisyonları
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, example: crypto-line-BTC-1790553600000 } }
 *     responses:
 *       200: { description: "piyasa gövdesi + myPositions" }
 *       404: { description: MARKET_NOT_FOUND · bayrak kapalı }
 */
router.get(
  '/:id',
  sar(async (req, res) => {
    res.json(await piyasaOku(uidOf(req), req.params.id, kaynak));
  }),
);

/**
 * @openapi
 * /sk/events/{id}/position:
 *   post:
 *     summary: YES ya da NO al — stake sanal $ (100 P1X = 1 $); aynı tarafa ek alım satıra eklenir
 *     description: >
 *       Giriş kilitte (lockAt) kapanır. Çözümde kazanan taraf havuzu arcade settle() kuralıyla
 *       bölüşür; kazanan tarafta stake yoksa ya da fiyat tam çizgideyse herkes iade alır;
 *       çözüm anında fiyat ölçülemezse VOID + iade.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [side, stake]
 *             properties:
 *               side: { type: string, enum: [yes, no] }
 *               stake: { type: number, enum: [10, 50, 100, 250] }
 *     responses:
 *       201: { description: "{ id, marketId, side, stake, buys, multiple, outcome, payout, profit, settledAt, added, lockAt, resolvesAt, pools:{yes,no}, odds:{yes,no} }" }
 *       400: { description: side/stake geçersiz }
 *       404: { description: MARKET_NOT_FOUND · bayrak kapalı }
 *       409: { description: ROUND_LOCKED · MARKET_RESOLVED · NO_FUNDS · PRICE_OFFLINE · ACCOUNT_REQUIRED }
 */
router.post(
  '/:id/position',
  validator(etkinlikPozisyonSchema),
  sar(async (req, res) => {
    res.status(201).json(await pozisyonAl(uidOf(req), req.params.id, req.body.side, req.body.stake, kaynak));
  }),
);

export default router;
