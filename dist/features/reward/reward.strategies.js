"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleCreateOrderStrategy = exports.handleApplySignalStrategy = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const handleApplySignalStrategy = async (userId, payload, params) => {
    if (params?.requiredPair) {
        return payload.pair === params.requiredPair;
    }
    return true;
};
exports.handleApplySignalStrategy = handleApplySignalStrategy;
const handleCreateOrderStrategy = async (userId, payload, params) => {
    const minOrderCount = params?.minOrderCount || 1;
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const orderCount = await db_1.default.deployment.count({
        where: {
            userId: userId,
            createdAt: { gte: startOfDay },
        },
    });
    return orderCount >= minOrderCount;
};
exports.handleCreateOrderStrategy = handleCreateOrderStrategy;
//# sourceMappingURL=reward.strategies.js.map