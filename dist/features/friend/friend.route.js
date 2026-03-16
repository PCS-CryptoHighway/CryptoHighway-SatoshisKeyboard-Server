"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const friend_schema_1 = require("./friend.schema");
const friend_controller_1 = require("./friend.controller");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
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
router.post('/requests', (0, validator_1.validator)(friend_schema_1.createFriendRequestSchema), friend_controller_1.createFriendRequestHandler);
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
router.post('/requests/:id/accept', friend_controller_1.acceptFriendRequestHandler);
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
router.post('/requests/:id/reject', friend_controller_1.rejectFriendRequestHandler);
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
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), friend_controller_1.listFriendsHandler);
router.get('/requests', (0, validator_1.validator)(schema_1.listItemRequestSchema), friend_controller_1.listFriendRequestsHandler);
exports.default = router;
//# sourceMappingURL=friend.route.js.map