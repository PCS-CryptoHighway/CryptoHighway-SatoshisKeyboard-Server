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
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(user_schema_1.createUserSchema), user_controller_1.createUserHandler);
router.get('/:id', user_controller_1.getUserHandler);
router.put('/:id', (0, validator_1.validator)(user_schema_1.updateUserSchema), user_controller_1.updateUserHandler);
router.delete('/:id', user_controller_1.deleteUserHandler);
router.get('/:id/wallet', user_controller_1.getUserWalletHandler);
router.get('/', user_controller_1.listUsersHandler);
router.use('/:id/store', user_store_route_1.default);
router.use('/:id/items', user_item_route_1.default);
router.use('/:id/notifications', user_notification_route_1.default);
//TODO: change-email, change-password için endpointler
exports.default = router;
//# sourceMappingURL=user.route.js.map