import { Router } from 'express';
import {
  refineItemHandler,
  getPreviewHandler,
  getBlueprintsHandler,
  getRefinableInventoryHandler,
  getSacrificeCandidatesHandler,
  getScrollInventoryHandler,
  refineMasterCheckHandler,
  getProvingLedgerHandler,
} from './refinement.controller';
import { validator } from '../../core/middlewares/validator';
import { RefineItemRequestSchema } from './refinement.schema';

const router = Router();

/**
 * Refinement Routes
 */

/**
 * @openapi
 * /refinement/blueprints:
 *   get:
 *     summary: Item blueprint'lerini getir
 *     tags: [Refinement]
 *     responses:
 *       200:
 *         description: Blueprint listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Get all item blueprints (Scaling stats)
router.get('/blueprints', getBlueprintsHandler);

/**
 * @openapi
 * /refinement/proving:
 *   get:
 *     summary: Sınanma defteri — oyuncunun kendi Reforge denemeleri
 *     tags: [Refinement]
 *     responses:
 *       200:
 *         description: Deneme sayısı · gösterilen oran · yaşanan oran · bant
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// SINANMA DEFTERİ — rota DOĞUMDA atandı ([[feedback_route_at_birth.md]]).
// Ad yüzeyin adıdır: THE PROVING.
router.get('/proving', getProvingLedgerHandler);

/**
 * @openapi
 * /refinement/preview/{userItemId}:
 *   get:
 *     summary: Refinement önizlemesi
 *     tags: [Refinement]
 *     parameters:
 *       - in: path
 *         name: userItemId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Önizleme (maliyet, şans, malzeme)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     cost:
 *                       type: number
 *                     chance:
 *                       type: number
 *                     materials:
 *                       type: array
 *                       items:
 *                         type: object
 */
// Get preview of next level (Cost, Chance, Materials)
router.get('/preview/:userItemId', getPreviewHandler);

/**
 * @openapi
 * /refinement/refine:
 *   post:
 *     summary: Item refine et
 *     tags: [Refinement]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userItemId]
 *             properties:
 *               userItemId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Refinement sonucu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     success:
 *                       type: boolean
 *                     newLevel:
 *                       type: integer
 */
// Attempt to refine item
router.post('/refine', validator(RefineItemRequestSchema), refineItemHandler);

/**
 * @openapi
 * /refinement/refinable-items:
 *   get:
 *     summary: User'ın refine edilebilir itemleri (ITEM_BLUEPRINTS'te olan)
 *     tags: [Refinement]
 */
router.get('/refinable-items', getRefinableInventoryHandler);

/**
 * @openapi
 * /refinement/sacrifice-candidates/{userItemId}:
 *   get:
 *     summary: Verilen target için sacrifice adayları
 *     tags: [Refinement]
 *     parameters:
 *       - in: path
 *         name: userItemId
 *         required: true
 *         schema: { type: string }
 */
router.get('/sacrifice-candidates/:userItemId', getSacrificeCandidatesHandler);

/**
 * @openapi
 * /refinement/scrolls:
 *   get:
 *     summary: Copy + Boost scroll inventory
 *     tags: [Refinement]
 */
router.get('/scrolls', getScrollInventoryHandler);

/**
 * @openapi
 * /refinement/refine-master-check/{userItemId}:
 *   get:
 *     summary: RefineMaster level pre-submit kontrol
 *     tags: [Refinement]
 *     parameters:
 *       - in: path
 *         name: userItemId
 *         required: true
 *         schema: { type: string }
 */
router.get('/refine-master-check/:userItemId', refineMasterCheckHandler);

export default router;
