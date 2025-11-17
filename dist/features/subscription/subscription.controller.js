"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGoogleWebhookHandler = exports.handleAppleWebhookHandler = void 0;
const subscription_service_1 = require("./subscription.service");
// TESTLER YAZILACAK VE TEST EDİLECEK
const handleAppleWebhookHandler = async (req, res, next) => {
    try {
        await (0, subscription_service_1.processAppleWebhook)(req.body);
        res.status(200).json({ status: 'received' });
    }
    catch (error) {
        next(error);
    }
};
exports.handleAppleWebhookHandler = handleAppleWebhookHandler;
const handleGoogleWebhookHandler = async (req, res, next) => {
    try {
        await (0, subscription_service_1.processGoogleWebhook)(req.body);
        res.status(200).json({ status: 'received' });
    }
    catch (error) {
        next(error);
    }
};
exports.handleGoogleWebhookHandler = handleGoogleWebhookHandler;
//# sourceMappingURL=subscription.controller.js.map