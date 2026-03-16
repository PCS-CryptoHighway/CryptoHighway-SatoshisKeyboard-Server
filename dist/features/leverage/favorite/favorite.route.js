"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const favorite_schema_1 = require("./favorite.schema");
const favorite_controller_1 = require("./favorite.controller");
const router = (0, express_1.Router)();
//TODO: TESTLER YAZILACAK
/**
 * @openapi
 * /favorites:
 *   post:
 *     summary: Favori coin ekle
 *     tags: [Leverage]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin]
 *             properties:
 *               coin:
 *                 type: string
 *                 example: BTC
 *     responses:
 *       201:
 *         description: Favori eklendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Favori coinleri listele
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Favori coin listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', (0, validator_1.validator)(favorite_schema_1.addFavoriteCoinRequestSchema), favorite_controller_1.addFavoriteCoinHandler);
router.get('/', favorite_controller_1.getFavoriteCoinsHandler);
/**
 * @openapi
 * /favorites/{coin}:
 *   delete:
 *     summary: Favori coin kaldır
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: coin
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Favori kaldırıldı
 */
router.delete('/:coin', favorite_controller_1.removeFavoriteCoinHandler);
exports.default = router;
//# sourceMappingURL=favorite.route.js.map