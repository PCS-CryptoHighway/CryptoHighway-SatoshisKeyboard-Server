import { Router } from 'express';
import { createApiKeyHandler } from './key.controller';
import { createApiKeyRequestSchema } from './key.schema';
import { validator } from '../../../core/middlewares/validator';

const router = Router();

/**
 * @openapi
 * /photon/key:
 *   post:
 *     summary: Photon API anahtarı oluştur
 *     tags: [Photon]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [scopes]
 *             properties:
 *               scopes:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: [minerift:room:create, minerift:room:join]
 *     responses:
 *       201:
 *         description: API anahtarı oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     apiKey:
 *                       type: string
 */
router.post('/', validator(createApiKeyRequestSchema), createApiKeyHandler);

export default router;
