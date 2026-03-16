"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const offer_controller_1 = require("./offer.controller");
const offer_schema_1 = require("./offer.schema");
const validator_1 = require("../../../core/middlewares/validator");
const schema_1 = require("../../../core/types/schema");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /offers:
 *   post:
 *     summary: P2P teklif oluştur
 *     tags: [P2P]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userItemId, price]
 *             properties:
 *               userItemId:
 *                 type: string
 *               price:
 *                 type: number
 *               type:
 *                 type: string
 *                 enum: [BUY, SELL]
 *     responses:
 *       201:
 *         description: Teklif oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: P2P tekliflerini listele
 *     tags: [P2P]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Teklif listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, permission_1.requirePermission)('offer/CREATE', ['USER']), (0, validator_1.validator)(offer_schema_1.createP2POfferRequestSchema), offer_controller_1.createP2POfferHandler);
/**
 * @openapi
 * /offers/{id}:
 *   delete:
 *     summary: P2P teklifini iptal et
 *     tags: [P2P]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif iptal edildi
 */
router.delete('/:id', (0, permission_1.requirePermission)('offer/DELETE', ['USER']), offer_controller_1.cancelP2POfferHandler);
router.get('/', (0, permission_1.requirePermission)('offer/READ', ['USER', 'ADMIN']), (0, validator_1.validator)(schema_1.listItemRequestSchema), offer_controller_1.listP2POffersHandler);
exports.default = router;
//# sourceMappingURL=offer.route.js.map