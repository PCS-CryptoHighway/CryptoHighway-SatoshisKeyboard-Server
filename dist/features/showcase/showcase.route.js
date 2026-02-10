"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const showcase_controller_1 = require("./showcase.controller");
const auth_1 = require("../../core/middlewares/auth");
const validator_1 = require("../../core/middlewares/validator");
const showcase_schema_1 = require("./showcase.schema");
const router = (0, express_1.Router)();
router.use(auth_1.authenticator);
router.get('/', showcase_controller_1.getShowcaseHandler);
router.post('/', (0, validator_1.validator)(showcase_schema_1.showcaseRequestSchema), showcase_controller_1.updateShowcaseHandler);
exports.default = router;
//# sourceMappingURL=showcase.route.js.map