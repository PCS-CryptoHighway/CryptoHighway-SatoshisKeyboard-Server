"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const key_controller_1 = require("./key.controller");
const key_schema_1 = require("./key.schema");
const validator_1 = require("../../../core/middlewares/validator");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /photon/key:
 *   post:
 *     summary: Photon API anahtarı oluştur
 *     tags: [Photon]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [scopes]
 *             properties:
 *               scopes:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: [minerift:room:create, minerift:room:join]
 *     responses:
 *       201:
 *         description: API anahtarı oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     apiKey:
 *                       type: string
 */
router.post('/', (0, validator_1.validator)(key_schema_1.createApiKeyRequestSchema), key_controller_1.createApiKeyHandler);
exports.default = router;
//# sourceMappingURL=key.route.js.map