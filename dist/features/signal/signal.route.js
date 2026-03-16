"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const signal_controller_1 = require("./signal.controller");
const validator_1 = require("../../core/middlewares/validator");
const signal_schema_1 = require("./signal.schema");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /signals:
 *   post:
 *     summary: Sinyal oluştur (Admin)
 *     tags: [Signal]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin, direction, entryPrice]
 *             properties:
 *               coin:
 *                 type: string
 *               direction:
 *                 type: string
 *                 enum: [LONG, SHORT]
 *               entryPrice:
 *                 type: number
 *               targets:
 *                 type: array
 *                 items:
 *                   type: number
 *               stopLoss:
 *                 type: number
 *     responses:
 *       201:
 *         description: Sinyal oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', (0, permission_1.requirePermission)('signal/CREATE', ['ADMIN']), (0, validator_1.validator)(signal_schema_1.createSignalRequestSchema), signal_controller_1.createSignalHandler);
/**
 * @openapi
 * /signals/current:
 *   get:
 *     summary: Aktif sinyal
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Aktif sinyal
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/current', signal_controller_1.getCurrentSignalHandler);
/**
 * @openapi
 * /signals/current:
 *   patch:
 *     summary: Güncel sinyali düzenle (Admin)
 *     tags: [Signal]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               coin:
 *                 type: string
 *               direction:
 *                 type: string
 *                 enum: [LONG, SHORT]
 *               entryPrice:
 *                 type: number
 *               targets:
 *                 type: array
 *                 items:
 *                   type: number
 *               stopLoss:
 *                 type: number
 *     responses:
 *       200:
 *         description: Sinyal güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.patch('/current', (0, permission_1.requirePermission)('signal/CREATE', ['ADMIN']), (0, validator_1.validator)(signal_schema_1.updateSignalRequestSchema), signal_controller_1.updateCurrentSignalHandler);
/**
 * @openapi
 * /signals/history:
 *   get:
 *     summary: Sinyal geçmişi
 *     tags: [Signal]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Sinyal geçmişi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/history', (0, validator_1.validator)(signal_schema_1.getSignalHistoryRequestSchema), signal_controller_1.getSignalHistoryHandler);
/**
 * @openapi
 * /signals/cards:
 *   get:
 *     summary: Sinyal kartları
 *     tags: [Signal]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Sinyal kartları
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/cards', (0, validator_1.validator)(signal_schema_1.getSignalHistoryRequestSchema), signal_controller_1.getSignalCardsHandler);
/**
 * @openapi
 * /signals/apply:
 *   post:
 *     summary: Sinyale katıl
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Sinyale katıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/apply', signal_controller_1.applySignalHandler);
exports.default = router;
//# sourceMappingURL=signal.route.js.map