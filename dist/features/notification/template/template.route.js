"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const template_controller_1 = require("./template.controller");
const validator_1 = require("../../../core/middlewares/validator");
const template_schema_1 = require("./template.schema");
const schema_1 = require("../../../core/types/schema");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(template_schema_1.createNotificationTemplateRequestSchema), (0, permission_1.requirePermission)('notification/template/CREATE', ['ADMIN']), template_controller_1.createNotificationTemplateHandler);
router.post('/:id/variants', (0, validator_1.validator)(template_schema_1.createNotificationTemplateVariantRequestSchema), (0, permission_1.requirePermission)('notification/template/CREATE', ['ADMIN']), template_controller_1.createNotificationTemplateVariantHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), (0, permission_1.requirePermission)('notification/template/READ', ['ADMIN']), template_controller_1.getNotificationTemplatesHandler);
router.get('/:id', (0, permission_1.requirePermission)('notification/template/READ', ['ADMIN']), template_controller_1.getNotificationTemplateByIdHandler);
router.get('/:id/variants', (0, validator_1.validator)(schema_1.listItemRequestSchema), (0, permission_1.requirePermission)('notification/template/READ', ['ADMIN']), template_controller_1.getNotificationVariantTemplatesHandler);
exports.default = router;
//# sourceMappingURL=template.route.js.map