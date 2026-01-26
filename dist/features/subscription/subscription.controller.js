"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGoogleWebhookHandler = exports.handleAppleWebhookHandler = exports.getUserSubscriptionsHandler = exports.getActiveSubscriptionHandler = void 0;
const subscription_service_1 = require("./subscription.service");
/**
 * Kullanıcının aktif aboneliğini getirir
 */
const getActiveSubscriptionHandler = async (req, res, next) => {
    try {
        const subscription = await (0, subscription_service_1.getUserActiveSubscription)(req.user.uid);
        res.status(200).json({ data: subscription });
    }
    catch (error) {
        next(error);
    }
};
exports.getActiveSubscriptionHandler = getActiveSubscriptionHandler;
/**
 * Kullanıcının tüm aboneliklerini getirir
 */
const getUserSubscriptionsHandler = async (req, res, next) => {
    try {
        const subscriptions = await (0, subscription_service_1.getUserSubscriptions)(req.user.uid);
        res.status(200).json({ data: subscriptions });
    }
    catch (error) {
        next(error);
    }
};
exports.getUserSubscriptionsHandler = getUserSubscriptionsHandler;
/**
 * Apple webhook handler
 */
const handleAppleWebhookHandler = async (req, res, next) => {
    try {
        const result = await (0, subscription_service_1.processAppleWebhook)(req.body);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.handleAppleWebhookHandler = handleAppleWebhookHandler;
/**
 * Google webhook handler
 */
const handleGoogleWebhookHandler = async (req, res, next) => {
    try {
        const result = await (0, subscription_service_1.processGoogleWebhook)(req.body);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.handleGoogleWebhookHandler = handleGoogleWebhookHandler;
//# sourceMappingURL=subscription.controller.js.map