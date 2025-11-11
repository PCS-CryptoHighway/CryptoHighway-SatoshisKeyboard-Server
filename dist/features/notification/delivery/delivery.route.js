"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const delivery_controller_1 = require("./delivery.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.get('/', (0, permission_1.requirePermission)('notification/delivery/READ', ['ADMIN']), delivery_controller_1.getNotificationsDeliveryListHandler);
exports.default = router;
//# sourceMappingURL=delivery.route.js.map