"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUnreadNotificationCountHandler = exports.markAllNotificationsAsReadHandler = exports.markNotificationAsReadHandler = exports.getUserNotificationsHandler = void 0;
const schema_1 = require("../../../core/types/schema");
const delivery_service_1 = require("../../notification/delivery/delivery.service");
const delivery_service_2 = require("../../notification/delivery/delivery.service");
//TODO: görüntülenen bildirimleri işaretleme yazılacak
//TODO: Testler yazılacak
const getUserNotificationsHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, delivery_service_1.getNotificationsDeliveryList)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getUserNotificationsHandler = getUserNotificationsHandler;
const markNotificationAsReadHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await (0, delivery_service_2.markNotificationAsRead)(id);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.markNotificationAsReadHandler = markNotificationAsReadHandler;
const markAllNotificationsAsReadHandler = async (req, res, next) => {
    try {
        const result = await (0, delivery_service_2.markAllNotificationsAsRead)();
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.markAllNotificationsAsReadHandler = markAllNotificationsAsReadHandler;
const getUnreadNotificationCountHandler = async (req, res, next) => {
    try {
        const result = await (0, delivery_service_2.getUnreadNotificationCount)();
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getUnreadNotificationCountHandler = getUnreadNotificationCountHandler;
//# sourceMappingURL=user.notification.controller.js.map