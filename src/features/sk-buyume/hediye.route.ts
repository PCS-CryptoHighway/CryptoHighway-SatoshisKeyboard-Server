/**
 * `/sk/gift*` — arkadaşa eşya hediyesi (M3-E). `sk.kimlikli.route.ts` bunu
 * `SK_GIFTS_ENABLED` kapısının ARKASINA bağlar (kapalı → 404).
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  hediyeAlHandler,
  hediyeAlSchema,
  hediyeGonderHandler,
  hediyeGonderSchema,
  hediyelerHandler,
} from './hediye.controller';

const router = Router();

/**
 * @openapi
 * /sk/gift:
 *   post:
 *     summary: Bir arkadaşa eşya hediye et (emanet — alınana ya da 7 gün dolana dek)
 *     description: >
 *       Yalnız arkadaşa, engelsiz ilişkide, yalnız eşya (gold hediye edilemez;
 *       H2O henüz kapalı). Nakitle alınmış kopya devredilemez (GEREK-1353).
 *       Eşya gönderenden hemen düşer; 7 gün alınmazsa gönderene döner.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [toUserId, itemCode, qty]
 *             properties:
 *               toUserId: { type: string }
 *               itemCode: { type: string }
 *               qty: { type: integer, minimum: 1 }
 *               level: { type: integer, minimum: 0, default: 0 }
 *     responses:
 *       201: { description: "{id, code, toUserId, itemCode, level, qty, status:WAITING, expiresAt}" }
 *       400: { description: GIFT_BAD_QUANTITY · GIFT_CURRENCY · GIFT_SELF · PURCHASED_ITEM_NOT_TRANSFERABLE }
 *       404: { description: GIFT_ITEM_NOT_FOUND · bayrak kapalı }
 *       409: { description: NOT_FRIEND · NO_ITEM · GIFT_H2O_CLOSED · ACCOUNT_REQUIRED }
 */
router.post('/gift', validator(hediyeGonderSchema), hediyeGonderHandler);

/**
 * @openapi
 * /sk/gift/claim:
 *   post:
 *     summary: Bana gönderilen hediyeyi kodla al
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code]
 *             properties:
 *               code: { type: string }
 *     responses:
 *       200: { description: "{id, status:CLAIMED, itemCode, level, qty, claimedAt}" }
 *       400: { description: GIFT_CODE_INVALID }
 *       404: { description: GIFT_NOT_FOUND (başkasının hediyesi dâhil) · bayrak kapalı }
 *       409: { description: GIFT_CLAIMED · GIFT_RETURNED · NOT_FRIEND (hediye gönderene döner) }
 */
router.post('/gift/claim', validator(hediyeAlSchema), hediyeAlHandler);

/**
 * @openapi
 * /sk/gifts:
 *   get:
 *     summary: Gönderdiğim ve aldığım hediyeler (son 50'şer) + kurallar
 *     tags: [SK]
 *     responses:
 *       200: { description: "sent · received (WAITING · CLAIMED · RETURNED) · rules" }
 *       404: { description: Bayrak kapalı }
 */
router.get('/gifts', hediyelerHandler);

export default router;
