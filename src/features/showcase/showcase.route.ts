import { Router } from 'express';
import { getShowcaseHandler, updateShowcaseHandler } from './showcase.controller';
import { authenticator } from '../../core/middlewares/auth';
import { validator } from '../../core/middlewares/validator';
import { showcaseRequestSchema } from './showcase.schema';

const router = Router();

router.use(authenticator);

/**
 * @openapi
 * /showcase:
 *   get:
 *     summary: Kullanıcının vitrinini getir
 *     tags: [Showcase]
 *     responses:
 *       200:
 *         description: Vitrin içeriği
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   post:
 *     summary: Vitrin güncelle
 *     tags: [Showcase]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [itemIds]
 *             properties:
 *               itemIds:
 *                 type: array
 *                 description: Ordered list of userItem IDs (max 3) to display in the showcase
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Vitrin güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/', getShowcaseHandler);
router.post('/', validator(showcaseRequestSchema), updateShowcaseHandler);

export default router;
