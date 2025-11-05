"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateLeaderboardConfigCommandSchema = exports.updateLeaderboardConfigRequestSchema = exports.createLeaderboardConfigCommandSchema = exports.createLeaderboardConfigRequestSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = __importDefault(require("zod"));
exports.createLeaderboardConfigRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string(),
        strategy: zod_1.default.nativeEnum(client_1.LeaderboardStrategy),
        rewardToken: zod_1.default.nativeEnum(client_1.RewardToken),
        sourceType: zod_1.default.nativeEnum(client_1.LeaderboardSourceType),
        gameId: zod_1.default.string().optional(),
        positionMode: zod_1.default.nativeEnum(client_1.PositionMode).optional(),
    }),
});
exports.createLeaderboardConfigCommandSchema = exports.createLeaderboardConfigRequestSchema.shape.body;
exports.updateLeaderboardConfigRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        strategy: zod_1.default.nativeEnum(client_1.LeaderboardStrategy).optional(),
        rewardToken: zod_1.default.nativeEnum(client_1.RewardToken).optional(),
        sourceType: zod_1.default.nativeEnum(client_1.LeaderboardSourceType).optional(),
        gameId: zod_1.default.string().optional(),
        positionMode: zod_1.default.nativeEnum(client_1.PositionMode).optional(),
    }),
});
exports.updateLeaderboardConfigCommandSchema = zod_1.default.object({
    name: zod_1.default.string(),
    strategy: zod_1.default.nativeEnum(client_1.LeaderboardStrategy).optional(),
    rewardToken: zod_1.default.nativeEnum(client_1.RewardToken).optional(),
    sourceType: zod_1.default.nativeEnum(client_1.LeaderboardSourceType).optional(),
    gameId: zod_1.default.string().optional(),
    positionMode: zod_1.default.nativeEnum(client_1.PositionMode).optional(),
});
//# sourceMappingURL=leaderboard.config.schema.js.map