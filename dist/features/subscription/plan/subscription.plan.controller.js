"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSubscriptionPlansHandler = exports.createSubscriptionPlanHandler = void 0;
const subscription_plan_service_1 = require("./subscription.plan.service");
const createSubscriptionPlanHandler = async (req, res, next) => {
    try {
        const subscriptionPlan = await (0, subscription_plan_service_1.createSubscriptionPlan)(req.body);
        res.status(201).json({ data: subscriptionPlan });
    }
    catch (error) {
        next(error);
    }
};
exports.createSubscriptionPlanHandler = createSubscriptionPlanHandler;
const getSubscriptionPlansHandler = async (req, res, next) => {
    try {
        const subscriptionPlans = await (0, subscription_plan_service_1.getSubscriptionPlans)();
        res.status(200).json({ data: subscriptionPlans });
    }
    catch (error) {
        next(error);
    }
};
exports.getSubscriptionPlansHandler = getSubscriptionPlansHandler;
//# sourceMappingURL=subscription.plan.controller.js.map