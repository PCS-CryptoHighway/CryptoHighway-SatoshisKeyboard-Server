"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const role_schema_1 = require("./role.schema");
const role_controller_1 = require("./role.controller");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.post('/', (0, permission_1.requirePermission)('role/CREATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.createRoleRequestSchema), role_controller_1.createRoleHandler);
router.put('/:id', (0, permission_1.requirePermission)('role/UPDATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.updateRoleRequestSchema), role_controller_1.updateRoleHandler);
router.delete('/:id', (0, permission_1.requirePermission)('role/DELETE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.deleteRoleRequestSchema), role_controller_1.deleteRoleHandler);
router.get('/:id', (0, permission_1.requirePermission)('role/READ', ['ADMIN']), (0, validator_1.validator)(role_schema_1.getRoleRequestSchema), role_controller_1.getRoleHandler);
router.get('/', (0, permission_1.requirePermission)('role/READ', ['ADMIN']), (0, validator_1.validator)(schema_1.listItemRequestSchema), role_controller_1.listRoleHandler);
router.post('/:id/permissions', (0, permission_1.requirePermission)('role/UPDATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.addRolePermissionsRequestSchema), role_controller_1.addRolePermissionsHandler);
router.delete('/:id/permissions', (0, permission_1.requirePermission)('role/UPDATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.deleteRolePermissionsRequestSchema), role_controller_1.deleteRolePermissionsHandler);
exports.default = router;
//# sourceMappingURL=role.route.js.map