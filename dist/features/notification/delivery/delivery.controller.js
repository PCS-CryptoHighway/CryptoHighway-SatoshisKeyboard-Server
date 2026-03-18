"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNotificationsDeliveryListHandler = exports.deleteAllNotificationsHandler = void 0;
const schema_1 = require("../../../core/types/schema");
const delivery_service_1 = require("./delivery.service");
const deleteAllNotificationsHandler = async (req, res, next) => {
    try {
        const result = await (0, delivery_service_1.deleteAllNotifications)();
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.deleteAllNotificationsHandler = deleteAllNotificationsHandler;
const getNotificationsDeliveryListHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, delivery_service_1.getNotificationsDeliveryList)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getNotificationsDeliveryListHandler = getNotificationsDeliveryListHandler;
//# sourceMappingURL=delivery.controller.js.map