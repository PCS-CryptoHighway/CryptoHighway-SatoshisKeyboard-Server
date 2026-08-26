import { Router } from 'express';
import { sendGiftHandler } from './gift.controller';

const router = Router();

/**
 * @openapi
 * /gifts:
 *   post:
 *     summary: Bir arkadaşa item hediye et
 *     description: >
 *       Yalnız arkadaşa, yalnız engelsiz ilişkide, yalnız item (para değil).
 *       Gerçek parayla alınmış kopya (origin=PURCHASE) hediye EDİLEMEZ —
 *       kapı transferin kendisindedir (GEREK-1353), burada tekrarlanmaz.
 *     tags: [Gift]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [toUserId, userItemId]
 *             properties:
 *               toUserId:
 *                 type: string
 *               userItemId:
 *                 type: string
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 default: 1
 *     responses:
 *       201:
 *         description: Hediye gönderildi
 *       400:
 *         description: PURCHASED_ITEM_NOT_TRANSFERABLE · GIFT_CURRENCY · GIFT_BAD_QUANTITY · GIFT_SELF
 *       403:
 *         description: GIFT_NOT_FRIEND · GIFT_BLOCKED · GIFT_NOT_OWNER
 */
router.post('/', sendGiftHandler);

export default router;
