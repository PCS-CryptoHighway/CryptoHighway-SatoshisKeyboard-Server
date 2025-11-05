"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const pre_registration_schema_1 = require("./pre-registration.schema");
const validator_1 = require("../../core/middlewares/validator");
const pre_registration_controller_1 = require("./pre-registration.controller");
const auth_1 = require("../../core/middlewares/auth");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
router.post('/request', (0, validator_1.validator)(pre_registration_schema_1.preRegistrationRequestSchema), pre_registration_controller_1.preRegistrationRequestHandler);
router.get('/verify', (0, validator_1.validator)(pre_registration_schema_1.preRegistrationVerifySchema), pre_registration_controller_1.preRegistrationVerifyHandler);
router.get('/', auth_1.authenticator, (0, validator_1.validator)(schema_1.listItemRequestSchema), pre_registration_controller_1.getPreRegistrationsHandler);
exports.default = router;
//# sourceMappingURL=pre-registration.route.js.map