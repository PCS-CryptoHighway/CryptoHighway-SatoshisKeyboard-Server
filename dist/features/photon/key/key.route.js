"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const key_controller_1 = require("./key.controller");
const key_schema_1 = require("./key.schema");
const validator_1 = require("../../../core/middlewares/validator");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(key_schema_1.createApiKeyRequestSchema), key_controller_1.createApiKeyHandler);
exports.default = router;
//# sourceMappingURL=key.route.js.map