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
 *     summary: Pozisyonun TP/SL tetik seviyelerini kur/değiştir/temizle (TAM DEĞİŞTİRME)
 *     description: >
 *       Gövdede olmayan alan null yazılır (temizlenir); boş gövde `{}` ikisini
 *       birden kaldırır. `X-TpSl-Semantics: 2` başlığı ZORUNLUDUR.
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: header
 *         name: X-TpSl-Semantics
 *         required: true
 *         schema:
 *           type: string
 *           enum: ['2']
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               takeProfitPrice:
 *                 type: string
 *                 nullable: true
 *               stopLossPrice:
 *                 type: string
 *                 nullable: true
 *     responses:
 *       200:
 *         description: TP/SL yazıldı (band + willTriggerImmediately ile)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Gövde doğrulaması BİLEREK handler'ın içinde (`parseUpdateTpSlBody`):
// buradaki genel `validator()` `code`'suz `HttpError(400, …)` üretir ve
// `errorMiddleware` onu `UNKNOWN_ERROR`'a düşürür ⇒ sözleşmede yazan
// `TP_SL_INVALID_LEVEL` hiç çıkamazdı. Kod taşıyan tek parse noktası şemadadır.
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
