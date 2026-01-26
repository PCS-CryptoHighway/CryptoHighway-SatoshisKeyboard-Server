"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_controller_1 = require("./user.controller");
const validator_1 = require("../../core/middlewares/validator");
const user_schema_1 = require("./user.schema");
const user_store_route_1 = __importDefault(require("./store/user.store.route"));
const user_item_route_1 = __importDefault(require("./item/user.item.route"));
const user_notification_route_1 = __importDefault(require("./notification/user.notification.route"));
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(user_schema_1.createUserSchema), user_controller_1.createUserHandler);
router.get('/:id', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserHandler);
router.put('/:id', (0, validator_1.validator)(user_schema_1.updateUserSchema), (0, permission_1.requirePermission)('user/UPDATE', ['USER']), user_controller_1.updateUserHandler);
router.delete('/:id', (0, permission_1.requirePermission)('user/DELETE', ['USER']), user_controller_1.deleteUserHandler);
router.get('/:id/wallet', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserWalletHandler);
router.get('/:id/subscriptions/active', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserActiveSubscriptionHandler);
router.get('/:id/subscriptions', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserSubscriptionsHandler);
router.get('/', (0, permission_1.requirePermission)('user/READ'), user_controller_1.listUsersHandler);
router.use('/:id/store', (0, permission_1.requirePermission)('user/READ', ['USER']), user_store_route_1.default);
router.use('/:id/items', (0, permission_1.requirePermission)('user/READ', ['USER']), user_item_route_1.default);
router.use('/:id/notifications', (0, permission_1.requirePermission)('user/READ', ['USER']), user_notification_route_1.default);
//TODO: change-email, change-password için endpointler
exports.default = router;
//# sourceMappingURL=user.route.js.map