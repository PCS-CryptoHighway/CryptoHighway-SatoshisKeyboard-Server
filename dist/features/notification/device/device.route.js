"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const device_schema_1 = require("./device.schema");
const device_controller_1 = require("./device.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.post('/register', (0, validator_1.validator)(device_schema_1.createDeviceTokenSchema), (0, permission_1.requirePermission)('notification/device/CREATE', ['USER']), device_controller_1.createDeviceTokenHandler);
router.get('/', (0, permission_1.requirePermission)('notification/device/READ', ['USER']), device_controller_1.getActiveDeviceTokensHandler);
router.delete('/:id', (0, permission_1.requirePermission)('notification/device/DELETE', ['USER']), device_controller_1.revokeDeviceTokenHandler);
exports.default = router;
//# sourceMappingURL=device.route.js.map