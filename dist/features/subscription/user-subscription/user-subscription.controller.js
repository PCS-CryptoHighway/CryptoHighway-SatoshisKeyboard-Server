"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelUserSubscriptionHandler = exports.updateUserSubscriptionHandler = exports.createUserSubscriptionHandler = exports.listUserSubscriptionsHandler = void 0;
const user_subscription_service_1 = require("./user-subscription.service");
const listUserSubscriptionsHandler = async (req, res, next) => {
    try {
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const subscriptions = await (0, user_subscription_service_1.listUserSubscriptions)(search);
        res.status(200).json({ data: subscriptions });
    }
    catch (error) {
        next(error);
    }
};
exports.listUserSubscriptionsHandler = listUserSubscriptionsHandler;
const createUserSubscriptionHandler = async (req, res, next) => {
    try {
        // Date string'leri Date objesine çevir
        const body = {
            ...req.body,
            startsAt: req.body.startsAt ? new Date(req.body.startsAt) : undefined,
            expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : undefined,
        };
        const subscription = await (0, user_subscription_service_1.createUserSubscription)(body);
        res.status(201).json({ data: subscription });
    }
    catch (error) {
        next(error);
    }
};
exports.createUserSubscriptionHandler = createUserSubscriptionHandler;
const updateUserSubscriptionHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        // Date string'leri Date objesine çevir
        const body = {
            ...req.body,
            expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : undefined,
            cancelledAt: req.body.cancelledAt ? new Date(req.body.cancelledAt) : undefined,
        };
        const subscription = await (0, user_subscription_service_1.updateUserSubscription)({
            id,
            ...body,
        });
        res.status(200).json({ data: subscription });
    }
    catch (error) {
        next(error);
    }
};
exports.updateUserSubscriptionHandler = updateUserSubscriptionHandler;
const cancelUserSubscriptionHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const subscription = await (0, user_subscription_service_1.cancelUserSubscription)(id);
        res.status(200).json({ data: subscription });
    }
    catch (error) {
        next(error);
    }
};
exports.cancelUserSubscriptionHandler = cancelUserSubscriptionHandler;
//# sourceMappingURL=user-subscription.controller.js.map