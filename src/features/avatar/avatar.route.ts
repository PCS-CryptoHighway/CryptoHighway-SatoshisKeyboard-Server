import { Router } from 'express';
import { getAvatarsHandler } from './avatar.controller';

const router = Router();

/**
 * @openapi
 * /avatars:
 *   get:
 *     summary: Tüm avatarları listele
 *     tags: [Avatar]
 *     security: []
 *     responses:
 *       200:
 *         description: Avatar listesi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       url:
 *                         type: string
 */
router.get('/', getAvatarsHandler);

export default router;
