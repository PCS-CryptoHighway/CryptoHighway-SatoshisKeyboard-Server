"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.restoreSubscriptionHandler = void 0;
const subscription_restore_service_1 = require("./subscription-restore.service");
const restoreSubscriptionHandler = async (req, res, next) => {
    try {
        const subscription = await (0, subscription_restore_service_1.restoreSubscription)(req.body);
        res.status(200).json({ data: subscription });
    }
    catch (error) {
        next(error);
    }
};
exports.restoreSubscriptionHandler = restoreSubscriptionHandler;
//# sourceMappingURL=subscription-restore.controller.js.map