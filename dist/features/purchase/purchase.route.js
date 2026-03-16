"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const purchase_schema_1 = require("./purchase.schema");
const validator_1 = require("../../core/middlewares/validator");
const purchase_controller_1 = require("./purchase.controller");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /purchases:
 *   post:
 *     summary: Satın alma oluştur
 *     tags: [Purchase]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [productId, platform, receipt]
 *             properties:
 *               productId:
 *                 type: string
 *               platform:
 *                 type: string
 *                 enum: [ios, android]
 *               receipt:
 *                 type: string
 *     responses:
 *       201:
 *         description: Satın alma başarılı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Satın almaları listele
 *     tags: [Purchase]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Satın alma listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(purchase_schema_1.createPurchaseRequestSchema), purchase_controller_1.purchaseHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), purchase_controller_1.getAllPurchasesHandler);
exports.default = router;
//# sourceMappingURL=purchase.route.js.map