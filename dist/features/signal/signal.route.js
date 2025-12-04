"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const signal_controller_1 = require("./signal.controller");
const validator_1 = require("../../core/middlewares/validator");
const signal_schema_1 = require("./signal.schema");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.post('/', (0, permission_1.requirePermission)('signal/CREATE', ['ADMIN']), (0, validator_1.validator)(signal_schema_1.createSignalRequestSchema), signal_controller_1.createSignalHandler);
router.get('/current', signal_controller_1.getCurrentSignalHandler);
router.post('/apply', signal_controller_1.applySignalHandler);
router.get('/positions', signal_controller_1.getSignalPositionsHandler);
exports.default = router;
//# sourceMappingURL=signal.route.js.map