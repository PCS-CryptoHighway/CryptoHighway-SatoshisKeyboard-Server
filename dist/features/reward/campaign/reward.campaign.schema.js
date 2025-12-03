"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRewardCampaignCommandSchema = exports.createRewardCampaignRequestSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = __importDefault(require("zod"));
const zod_2 = require("../../../utils/zod");
const decimalLike = zod_1.default
    .union([
    zod_1.default.number().nonnegative(),
    zod_1.default.string().regex(/^\d+(\.\d+)?$/),
    zod_1.default.instanceof(client_1.Prisma.Decimal),
])
    .transform(v => (v instanceof client_1.Prisma.Decimal ? v : new client_1.Prisma.Decimal(v)));
exports.createRewardCampaignRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string().min(1, 'name is required'),
        durationDays: zod_1.default.number().int().min(1).max(365).optional(),
        type: zod_1.default.nativeEnum(client_1.RewardCampaignType).optional(),
        tasks: zod_1.default
            .array(zod_1.default.object({
            dayIndex: zod_1.default.number().int().min(1).optional(),
            taskType: zod_1.default.nativeEnum(client_1.RewardTaskType).optional(),
            rewardUsd: decimalLike.optional(),
            taskParams: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
        }))
            .optional(),
    }),
});
exports.createRewardCampaignCommandSchema = zod_1.default.object({
    name: zod_1.default.string().min(1),
    durationDays: zod_1.default.number().int().min(1).max(365).default(30),
    type: zod_1.default.nativeEnum(client_1.RewardCampaignType).default(client_1.RewardCampaignType.NEW_USER_DAILY),
    tasks: zod_1.default
        .array(zod_1.default.object({
        dayIndex: zod_1.default.number().int().min(1).optional(),
        taskType: zod_1.default.nativeEnum(client_1.RewardTaskType).optional(),
        rewardUsd: decimalLike.optional(),
        taskParams: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
    }))
        .optional(),
});
//# sourceMappingURL=reward.campaign.schema.js.map