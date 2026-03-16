"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mergefall_controller_1 = require("./mergefall.controller");
const express_1 = require("express");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /photon/mergefall:
 *   post:
 *     summary: Mergefall oyunu oluştur
 *     tags: [Mergefall]
 *     responses:
 *       201:
 *         description: Oyun oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', mergefall_controller_1.createMergefallHandler);
/**
 * @openapi
 * /photon/mergefall/{id}/score:
 *   post:
 *     summary: Mergefall skoru gönder
 *     tags: [Mergefall]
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
router.post('/:id/score', mergefall_controller_1.submitMergefallScoreHandler);
/**
 * @openapi
 * /photon/mergefall/{id}/finish:
 *   post:
 *     summary: Mergefall oyununu bitir
 *     tags: [Mergefall]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oyun bitti
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/finish', mergefall_controller_1.finishMergefallHandler);
exports.default = router;
//# sourceMappingURL=mergefall.route.js.map