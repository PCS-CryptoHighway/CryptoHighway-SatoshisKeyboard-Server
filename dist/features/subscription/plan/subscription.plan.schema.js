"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSubscriptionPlanCommandSchema = exports.createSubscriptionPlanRequestSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = __importDefault(require("zod"));
exports.createSubscriptionPlanRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string().min(1, 'Name is required'),
        storeProductId: zod_1.default.string().min(1, 'Store product is required'),
        duration: zod_1.default.nativeEnum(client_1.SubscriptionDuration),
        roleToAssignId: zod_1.default.string().min(1, 'Role to assign is required'),
        tierLevel: zod_1.default.number().min(1, 'Tier level is required'),
    }),
});
exports.createSubscriptionPlanCommandSchema = zod_1.default.object({
    name: zod_1.default.string().min(1, 'Name is required'),
    storeProductId: zod_1.default.string().min(1, 'Store product is required'),
    duration: zod_1.default.nativeEnum(client_1.SubscriptionDuration),
    roleToAssignId: zod_1.default.string().min(1, 'Role to assign is required'),
    tierLevel: zod_1.default.number().min(1, 'Tier level is required'),
});
//# sourceMappingURL=subscription.plan.schema.js.map