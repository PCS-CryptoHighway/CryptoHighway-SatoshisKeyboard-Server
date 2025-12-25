"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const schema_1 = require("../../../core/types/schema");
const user_notification_controller_1 = require("./user.notification.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)({ mergeParams: true });
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), (0, permission_1.requirePermission)('notification/user/READ', ['USER']), user_notification_controller_1.getUserNotificationsHandler);
router.post('/:id/read', user_notification_controller_1.markNotificationAsReadHandler);
router.post('/read', user_notification_controller_1.markAllNotificationsAsReadHandler);
router.get('/unread-count', user_notification_controller_1.getUnreadNotificationCountHandler);
exports.default = router;
//# sourceMappingURL=user.notification.route.js.map