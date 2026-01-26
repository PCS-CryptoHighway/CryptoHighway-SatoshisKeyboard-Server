"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_subscription_controller_1 = require("./user-subscription.controller");
const validator_1 = require("../../../core/middlewares/validator");
const user_subscription_schema_1 = require("./user-subscription.schema");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
// Kullanıcıyı abone et (Admin)
router.post('/', (0, permission_1.requirePermission)('subscription/CREATE', ['ADMIN']), (0, validator_1.validator)(user_subscription_schema_1.createUserSubscriptionRequestSchema), user_subscription_controller_1.createUserSubscriptionHandler);
// Aboneliği güncelle (Admin)
router.put('/:id', (0, permission_1.requirePermission)('subscription/UPDATE', ['ADMIN']), (0, validator_1.validator)(user_subscription_schema_1.updateUserSubscriptionRequestSchema), user_subscription_controller_1.updateUserSubscriptionHandler);
// Aboneliği iptal et (Admin)
router.post('/:id/cancel', (0, permission_1.requirePermission)('subscription/UPDATE', ['ADMIN']), user_subscription_controller_1.cancelUserSubscriptionHandler);
exports.default = router;
//# sourceMappingURL=user-subscription.route.js.map