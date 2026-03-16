"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const room_controller_1 = require("./room.controller");
const room_schema_1 = require("./room.schema");
const validator_1 = require("../../../../core/middlewares/validator");
const schema_1 = require("../../../../core/types/schema");
const permission_1 = require("../../../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /photon/minerift/rooms:
 *   post:
 *     summary: Minerift odası oluştur
 *     tags: [Minerift]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               maxPlayers:
 *                 type: integer
 *               bet:
 *                 type: number
 *     responses:
 *       201:
 *         description: Oda oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Minerift odaları listele
 *     tags: [Minerift]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Oda listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(room_schema_1.createRoomRequestSchema), room_controller_1.createRoomHandler);
router.get('/', (0, permission_1.requirePermission)('room/READ'), (0, validator_1.validator)(schema_1.listItemRequestSchema), room_controller_1.getRoomListHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}/join:
 *   post:
 *     summary: Minerift odasına katıl
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               bet:
 *                 type: number
 *     responses:
 *       200:
 *         description: Odaya katıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/join', (0, validator_1.validator)(room_schema_1.joinRoomRequestSchema), room_controller_1.joinRoomHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}/leave:
 *   post:
 *     summary: Minerift odasından ayrıl
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Odadan ayrıldı
 */
router.post('/:id/leave', room_controller_1.leaveRoomHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}/cancel:
 *   post:
 *     summary: Minerift odasını iptal et
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oda iptal edildi
 */
router.post('/:id/cancel', room_controller_1.cancelRoomHandler);
// router.post('/:id/change-host', changeHostHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}:
 *   get:
 *     summary: Minerift odası getir
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oda detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id', room_controller_1.getRoomHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}/participant:
 *   get:
 *     summary: Minerift odası katılımcı bilgisi
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Katılımcı bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id/participant', room_controller_1.getParticipantHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}/submit-score:
 *   post:
 *     summary: Minerift skoru gönder
 *     tags: [Minerift]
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
 *             required: [score]
 *             properties:
 *               score:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Skor gönderildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/submit-score', (0, validator_1.validator)(room_schema_1.submitScoreRequestSchema), room_controller_1.submitScoreHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}/start-game:
 *   post:
 *     summary: Minerift oyununu başlat
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oyun başlatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/start-game', room_controller_1.startGameHandler);
/**
 * @openapi
 * /photon/minerift/rooms/{id}/mine:
 *   post:
 *     summary: Minerift madencilik eylemi
 *     tags: [Minerift]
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
 *             required: [x, y]
 *             properties:
 *               x:
 *                 type: integer
 *               y:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Madencilik eylemi gerçekleştirildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/mine', (0, validator_1.validator)(room_schema_1.mineRequestSchema), room_controller_1.mineHandler);
exports.default = router;
//# sourceMappingURL=room.route.js.map