"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const ui_log_schema_1 = require("./ui-log.schema");
const ui_log_controller_1 = require("./ui-log.controller");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /logs/error:
 *   post:
 *     summary: UI hata logu oluştur
 *     tags: [UiLog]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               level:
 *                 type: string
 *                 example: error
 *               message:
 *                 type: string
 *               stack:
 *                 type: string
 *               userAgent:
 *                 type: string
 *               url:
 *                 type: string
 *     responses:
 *       201:
 *         description: Log oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/error', (0, validator_1.validator)(ui_log_schema_1.createUiLogRequestSchema), ui_log_controller_1.createUiLogHandler);
exports.default = router;
//# sourceMappingURL=ui-log.route.js.map