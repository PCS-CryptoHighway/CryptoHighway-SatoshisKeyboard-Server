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
router.post('/', (0, validator_1.validator)(configuration_schema_1.createConfigurationRequestSchema), configuration_middleware_1.validateConfigValue, configuration_controller_1.createConfigurationHandler);
router.put('/:id', (0, validator_1.validator)(configuration_schema_1.updateConfigurationRequestSchema), configuration_middleware_1.validateConfigValue, configuration_controller_1.updateConfigurationHandler);
router.delete('/:id', (0, validator_1.validator)(configuration_schema_1.deleteConfigurationRequestSchema), configuration_controller_1.deleteConfigurationHandler);
router.get('/:id', (0, validator_1.validator)(configuration_schema_1.getConfigurationRequestSchema), configuration_controller_1.getConfigurationHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), configuration_controller_1.listConfigurationHandler);
exports.default = router;
//# sourceMappingURL=configuration.route.js.map