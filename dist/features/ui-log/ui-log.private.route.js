"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const ui_log_schema_1 = require("./ui-log.schema");
const ui_log_controller_1 = require("./ui-log.controller");
const router = (0, express_1.Router)();
router.get('/error', (0, validator_1.validator)(ui_log_schema_1.listUiLogQuerySchema), ui_log_controller_1.listUiLogsHandler);
exports.default = router;
//# sourceMappingURL=ui-log.private.route.js.map