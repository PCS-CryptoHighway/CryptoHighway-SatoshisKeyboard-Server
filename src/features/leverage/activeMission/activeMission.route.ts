import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { closeAllActiveMissionsSchema } from './activeMission.schema';
import {
  addOrderHandler,
  closeAllActiveMissionsHandler,
  closePositionHandler,
  getPositionsHandler,
  harvestProfitsHandler,
  harvestPreviewHandler,
} from './activeMission.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

//TODO: TESTLER YAZILACAK

/**
 * @openapi
 * /active-intel/{id}:
 *   put:
 *     summary: Active mission'a deployment ekle
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [amount]
 *             properties:
 *               amount:
 *                 type: number
 *               powerMultiplier:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Deployment eklendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', addOrderHandler);

/**
 * @openapi
 * /active-intel/{id}/close:
 *   post:
 *     summary: Active mission kapat
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Active mission kapatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/close', closePositionHandler);

/**
 * @openapi
 * /active-intel:
 *   get:
 *     summary: Active mission listele
 *     tags: [Leverage]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: Active mission listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/', validator(listItemRequestSchema), getPositionsHandler);

/**
 * @openapi
 * /active-intel/close-all:
 *   delete:
 *     summary: Tüm active mission kapat
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Tüm active mission kapatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.delete('/close-all', closeAllActiveMissionsHandler);

/**
 * @openapi
 * /active-intel/harvest-profits:
 *   post:
 *     summary: Karları topla
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Karlar toplandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/harvest-profits', harvestProfitsHandler);

/**
 * @openapi
 * /active-intel/harvest-profits/preview:
 *   get:
 *     summary: Kar toplama önizlemesi
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Önizleme bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalProfit:
 *                       type: number
 *                     positions:
 *                       type: array
 *                       items:
 *                         type: object
 */
router.get('/harvest-profits/preview', harvestPreviewHandler);
export default router;
