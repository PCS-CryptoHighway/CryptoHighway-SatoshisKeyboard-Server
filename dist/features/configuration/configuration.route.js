"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const configuration_middleware_1 = require("./configuration.middleware");
const schema_1 = require("../../core/types/schema");
const validator_1 = require("../../core/middlewares/validator");
const configuration_schema_1 = require("./configuration.schema");
const configuration_controller_1 = require("./configuration.controller");
const router = (0, express_1.Router)();
/**
 * Configuration Routes
 * POST   /      -> Konfigürasyon oluştur
 * PUT    /:id   -> Konfigürasyon güncelle
 * DELETE /:id   -> Konfigürasyon sil
 * GET    /:id   -> Konfigürasyon getir
 * GET    /      -> Konfigürasyon listele
 */
/**
 * @openapi
 * /configurations:
 *   post:
 *     summary: Konfigürasyon oluştur
 *     tags: [Configuration]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [key, value, type]
 *             properties:
 *               key:
 *                 type: string
 *               value:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [string, number, boolean, json]
 *               description:
 *                 type: string
 *     responses:
 *       201:
 *         description: Konfigürasyon oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Konfigürasyonları listele
 *     tags: [Configuration]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *     responses:
 *       200:
 *         description: Konfigürasyon listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(configuration_schema_1.createConfigurationRequestSchema), configuration_middleware_1.validateConfigValue, configuration_controller_1.createConfigurationHandler);
/**
 * @openapi
 * /configurations/{id}:
 *   put:
 *     summary: Konfigürasyon güncelle
 *     tags: [Configuration]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               value:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Konfigürasyon sil
 *     tags: [Configuration]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Silindi
 *   get:
 *     summary: Konfigürasyon getir
 *     tags: [Configuration]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Konfigürasyon detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', (0, validator_1.validator)(configuration_schema_1.updateConfigurationRequestSchema), configuration_middleware_1.validateConfigValue, configuration_controller_1.updateConfigurationHandler);
router.delete('/:id', (0, validator_1.validator)(configuration_schema_1.deleteConfigurationRequestSchema), configuration_controller_1.deleteConfigurationHandler);
router.get('/:id', (0, validator_1.validator)(configuration_schema_1.getConfigurationRequestSchema), configuration_controller_1.getConfigurationHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), configuration_controller_1.listConfigurationHandler);
exports.default = router;
//# sourceMappingURL=configuration.route.js.map