import { Router } from 'express';
import { createP2PTradeRequestSchema } from './trade.schema';
import { validator } from '../../../core/middlewares/validator';
import { createP2PTradeHandler, listP2PTradesHandler } from './trade.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /trades:
 *   post:
 *     summary: P2P takas oluştur
 *     tags: [P2P]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [offerId]
 *             properties:
 *               offerId:
 *                 type: string
 *     responses:
 *       201:
 *         description: Takas oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: P2P takasları listele
 *     tags: [P2P]
 *     responses:
 *       200:
 *         description: Takas listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post(
  '/',
  requirePermission('trade/CREATE', ['USER']),
  validator(createP2PTradeRequestSchema),
  createP2PTradeHandler,
);
router.get('/', requirePermission('trade/READ', ['USER', 'ADMIN']), listP2PTradesHandler);

export default router;
