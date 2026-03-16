import { Router } from 'express';
import { refineItemHandler, getPreviewHandler, getBlueprintsHandler } from './refinement.controller';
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

export default router;
