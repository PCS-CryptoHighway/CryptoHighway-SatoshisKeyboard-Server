"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const permission_schema_1 = require("./permission.schema");
const permission_controller_1 = require("./permission.controller");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(permission_schema_1.createPermissionRequestSchema), permission_controller_1.createPermissionHandler);
router.put('/:id', (0, validator_1.validator)(permission_schema_1.updatePermissionRequestSchema), permission_controller_1.updatePermissionHandler);
router.delete('/:id', (0, validator_1.validator)(permission_schema_1.permissionIdParamSchema), permission_controller_1.deletePermissionHandler);
router.get('/:id', (0, validator_1.validator)(permission_schema_1.permissionIdParamSchema), permission_controller_1.getPermissionHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), permission_controller_1.listPermissionHandler);
exports.default = router;
//# sourceMappingURL=permission.route.js.map