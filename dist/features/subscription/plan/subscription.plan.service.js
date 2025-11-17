"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSubscriptionPlan = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const subscription_plan_schema_1 = require("./subscription.plan.schema");
const createSubscriptionPlan = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(subscription_plan_schema_1.createSubscriptionPlanCommandSchema, data);
        const subscriptionPlan = await db_1.default.subscriptionPlan.create({
            data: {
                ...parsed,
            },
        });
        return subscriptionPlan;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SubscriptionPlan');
    }
};
exports.createSubscriptionPlan = createSubscriptionPlan;
//# sourceMappingURL=subscription.plan.service.js.map