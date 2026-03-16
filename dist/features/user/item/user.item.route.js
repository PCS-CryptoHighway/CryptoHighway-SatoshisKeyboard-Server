"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_item_controller_1 = require("./user.item.controller");
const schema_1 = require("../../../core/types/schema");
const validator_1 = require("../../../core/middlewares/validator");
const router = (0, express_1.Router)({ mergeParams: true });
/**
 * @openapi
 * /users/{id}/items:
 *   get:
 *     summary: Kullanıcının itemleri
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), user_item_controller_1.getUserItemsHandler);
/**
 * @openapi
 * /users/{id}/items/game/{gameSlug}:
 *   get:
 *     summary: Kullanıcının oyuna ait itemleri
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: gameSlug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oyun itemleri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/game/:gameSlug', user_item_controller_1.getUserGameItemsHandler);
/**
 * @openapi
 * /users/{id}/items/equipped/{gameSlug}:
 *   get:
 *     summary: Kullanıcının oyun için donatılmış itemleri
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: gameSlug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Donatılmış itemler
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/equipped/:gameSlug', user_item_controller_1.getEquippedGameItemsHandler);
/**
 * @openapi
 * /users/{id}/items/equip:
 *   post:
 *     summary: Item donat
 *     tags: [UserItem]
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
 *             required: [userItemId, gameSlug, slot]
 *             properties:
 *               userItemId:
 *                 type: string
 *               gameSlug:
 *                 type: string
 *               slot:
 *                 type: string
 *     responses:
 *       200:
 *         description: Item donatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/equip', user_item_controller_1.equipUserItemHandler);
/**
 * @openapi
 * /users/{id}/items/equip/{gameSlug}/{slot}:
 *   delete:
 *     summary: Item donanımını kaldır
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: gameSlug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: slot
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Donanım kaldırıldı
 */
router.delete('/equip/:gameSlug/:slot', user_item_controller_1.unequipUserItemHandler);
/**
 * @openapi
 * /users/{id}/items/{itemId}:
 *   get:
 *     summary: Kullanıcının itemini getir
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Item detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:itemId', user_item_controller_1.getUserItemByItemIdHandler);
exports.default = router;
//# sourceMappingURL=user.item.route.js.map