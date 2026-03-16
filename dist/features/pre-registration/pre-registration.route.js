"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const pre_registration_schema_1 = require("./pre-registration.schema");
const validator_1 = require("../../core/middlewares/validator");
const pre_registration_controller_1 = require("./pre-registration.controller");
const auth_1 = require("../../core/middlewares/auth");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /pre-registrations/request:
 *   post:
 *     summary: Ön kayıt talebi oluştur
 *     tags: [PreRegistration]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: Ön kayıt talebi alındı
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/request', (0, validator_1.validator)(pre_registration_schema_1.preRegistrationRequestSchema), pre_registration_controller_1.preRegistrationRequestHandler);
/**
 * @openapi
 * /pre-registrations/verify:
 *   get:
 *     summary: Ön kaydı doğrula
 *     tags: [PreRegistration]
 *     security: []
 *     parameters:
 *       - in: query
 *         name: token
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Doğrulama başarılı
 *       400:
 *         description: Geçersiz token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/verify', (0, validator_1.validator)(pre_registration_schema_1.preRegistrationVerifySchema), pre_registration_controller_1.preRegistrationVerifyHandler);
/**
 * @openapi
 * /pre-registrations:
 *   get:
 *     summary: Ön kayıtları listele (yetkilendirilmiş)
 *     tags: [PreRegistration]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Ön kayıt listesi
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
router.get('/', auth_1.authenticator, (0, validator_1.validator)(schema_1.listItemRequestSchema), pre_registration_controller_1.getPreRegistrationsHandler);
exports.default = router;
//# sourceMappingURL=pre-registration.route.js.map