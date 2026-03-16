import { Router } from 'express';
import { createFriendRequestSchema } from './friend.schema';
import {
  acceptFriendRequestHandler,
  createFriendRequestHandler,
  listFriendsHandler,
  rejectFriendRequestHandler,
  listFriendRequestsHandler,
} from './friend.controller';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

/**
 * @openapi
 * /friends/requests:
 *   post:
 *     summary: Arkadaşlık isteği gönder
 *     tags: [Friend]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       201:
 *         description: İstek gönderildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Arkadaşlık isteklerini listele
 *     tags: [Friend]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: İstek listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/requests', validator(createFriendRequestSchema), createFriendRequestHandler);

/**
 * @openapi
 * /friends/requests/{id}/accept:
 *   post:
 *     summary: Arkadaşlık isteğini kabul et
 *     tags: [Friend]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: İstek kabul edildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/requests/:id/accept', acceptFriendRequestHandler);

/**
 * @openapi
 * /friends/requests/{id}/reject:
 *   post:
 *     summary: Arkadaşlık isteğini reddet
 *     tags: [Friend]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: İstek reddedildi
 */
router.post('/requests/:id/reject', rejectFriendRequestHandler);

/**
 * @openapi
 * /friends:
 *   get:
 *     summary: Arkadaşları listele
 *     tags: [Friend]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Arkadaş listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/', validator(listItemRequestSchema), listFriendsHandler);
router.get('/requests', validator(listItemRequestSchema), listFriendRequestsHandler);

export default router;
