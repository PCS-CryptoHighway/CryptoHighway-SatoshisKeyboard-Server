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
 *   get:
 *     summary: UI hata loglarını listele (Yetkilendirilmiş)
 *     tags: [UiLog]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *     responses:
 *       200:
 *         description: Log listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 *       401:
 *         description: Yetkisiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/error', (0, validator_1.validator)(ui_log_schema_1.listUiLogQuerySchema), ui_log_controller_1.listUiLogsHandler);
exports.default = router;
//# sourceMappingURL=ui-log.private.route.js.map