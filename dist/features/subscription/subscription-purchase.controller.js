"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.purchaseSubscriptionHandler = void 0;
const subscription_purchase_service_1 = require("./subscription-purchase.service");
const purchaseSubscriptionHandler = async (req, res, next) => {
    try {
        const subscription = await (0, subscription_purchase_service_1.purchaseSubscription)(req.body);
        res.status(201).json({ data: subscription });
    }
    catch (error) {
        next(error);
    }
};
exports.purchaseSubscriptionHandler = purchaseSubscriptionHandler;
//# sourceMappingURL=subscription-purchase.controller.js.map