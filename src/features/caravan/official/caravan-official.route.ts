import { Router } from 'express';
import { resmiAlimHandler, resmiVitrinHandler } from './caravan-official.controller';

const router = Router();

/**
 * @openapi
 * /caravan/official:
 *   get:
 *     summary: CARAVAN · OFFICIAL — the system store (fixed Gold prices, not an order book)
 *     tags: [Caravan]
 *     responses:
 *       200:
 *         description: Official catalog rows that resolve to an ACTIVE item; unresolved codes are listed in `unavailable`.
 */
router.get('/', resmiVitrinHandler);

/**
 * @openapi
 * /caravan/official/purchase:
 *   post:
 *     summary: Buy from CARAVAN · OFFICIAL with Gold (idempotent by clientKey)
 *     tags: [Caravan]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [itemCode, clientKey]
 *             properties:
 *               itemCode:
 *                 type: string
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 10
 *               clientKey:
 *                 type: string
 *                 minLength: 8
 *                 maxLength: 64
 *     responses:
 *       200:
 *         description: Purchased (or replayed with the same clientKey — no second charge)
 *       400:
 *         description: INSUFFICIENT_GOLD · INVALID_QUANTITY · INVALID_REQUEST
 *       404:
 *         description: NOT_IN_OFFICIAL_CATALOG
 *       409:
 *         description: ITEM_NOT_AVAILABLE · CLIENT_KEY_REUSED
 */
router.post('/purchase', resmiAlimHandler);

export default router;
