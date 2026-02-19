"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const auth_schema_1 = require("./auth.schema");
const auth_controller_1 = require("./auth.controller");
const router = (0, express_1.Router)();
/**
 * Auth Routes
 * POST /verifications         -> Doğrulama kodu gönder
 * POST /verifications/confirm -> Doğrulama kodunu onayla
 */
router.post('/verifications', (0, validator_1.validator)(auth_schema_1.verifyRequestSchema), auth_controller_1.sendVerificationCodeHandler);
router.post('/verifications/confirm', (0, validator_1.validator)(auth_schema_1.confirmVerificationSchema), auth_controller_1.confirmVerificationHandler);
router.post('/reset-password', (0, validator_1.validator)(auth_schema_1.resetPasswordSchema), auth_controller_1.resetPasswordHandler);
router.post('/check-email', (0, validator_1.validator)(auth_schema_1.checkEmailSchema), auth_controller_1.checkEmailHandler);
router.post('/check-username', (0, validator_1.validator)(auth_schema_1.checkUsernameSchema), auth_controller_1.checkUsernameHandler);
router.post('/check-user-existence', (0, validator_1.validator)(auth_schema_1.checkEmailSchema), auth_controller_1.checkUserExistenceHandler);
exports.default = router;
//# sourceMappingURL=auth.route.js.map