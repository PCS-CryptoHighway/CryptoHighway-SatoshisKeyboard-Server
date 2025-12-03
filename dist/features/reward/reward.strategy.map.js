"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REWARD_TASK_STRATEGIES = void 0;
const client_1 = require("@prisma/client");
const reward_strategies_1 = require("./reward.strategies");
exports.REWARD_TASK_STRATEGIES = {
    [client_1.RewardTaskType.APPLY_SIGNAL_ONCE]: reward_strategies_1.handleApplySignalStrategy,
    [client_1.RewardTaskType.CREATE_ORDER_AT_LEAST_N]: reward_strategies_1.handleCreateOrderStrategy,
    [client_1.RewardTaskType.LOGIN_ONCE]: async () => true,
};
//# sourceMappingURL=reward.strategy.map.js.map