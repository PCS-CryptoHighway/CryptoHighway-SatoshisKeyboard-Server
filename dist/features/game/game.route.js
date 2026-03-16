"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const game_controller_1 = require("./game.controller");
const game_schema_1 = require("./game.schema");
const schema_1 = require("../../core/types/schema");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * Game Routes
 * POST   /            -> Oyun oluştur
 * PUT    /:id         -> Oyun güncelle
 * DELETE /:id         -> Oyun sil
 * GET    /:id         -> Oyun getir (includes destekler)
 * GET    /            -> Oyun listele
 */
/**
 * @openapi
 * /games:
 *   post:
 *     summary: Oyun oluştur (Admin)
 *     tags: [Game]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, slug]
 *             properties:
 *               name:
 *                 type: string
 *               slug:
 *                 type: string
 *               description:
 *                 type: string
 *               thumbnail:
 *                 type: string
 *     responses:
 *       201:
 *         description: Oyun oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Oyunları listele
 *     tags: [Game]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Oyun listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(game_schema_1.createGameRequestSchema), (0, permission_1.requirePermission)('game/CREATE', ['ADMIN']), game_controller_1.createGameHandler);
/**
 * @openapi
 * /games/{id}:
 *   put:
 *     summary: Oyun güncelle (Admin)
 *     tags: [Game]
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
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               thumbnail:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Oyun sil (Admin)
 *     tags: [Game]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Silindi
 *   get:
 *     summary: Oyun getir
 *     tags: [Game]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Oyun detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', (0, validator_1.validator)(game_schema_1.updateGameRequestSchema), (0, permission_1.requirePermission)('game/UPDATE', ['ADMIN']), game_controller_1.updateGameHander);
router.delete('/:id', (0, validator_1.validator)(game_schema_1.deleteGameRequestSchema), (0, permission_1.requirePermission)('game/DELETE', ['ADMIN']), game_controller_1.deleteGameHandler);
router.get('/:id', (0, validator_1.validator)(game_schema_1.getGameRequestSchema), (0, permission_1.requirePermission)('game/READ', ['USER']), game_controller_1.getGameHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), (0, permission_1.requirePermission)('game/QUERY', ['USER']), game_controller_1.listGameHandler);
exports.default = router;
//# sourceMappingURL=game.route.js.map