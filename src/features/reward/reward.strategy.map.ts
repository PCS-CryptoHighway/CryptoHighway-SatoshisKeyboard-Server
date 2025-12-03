import { RewardTaskType } from '@prisma/client';
import { RewardTaskHandler } from './reward.strategy.types';
import { handleApplySignalStrategy, handleCreateOrderStrategy } from './reward.strategies';

export const REWARD_TASK_STRATEGIES: Record<RewardTaskType, RewardTaskHandler> = {
  [RewardTaskType.APPLY_SIGNAL_ONCE]: handleApplySignalStrategy,
  [RewardTaskType.CREATE_ORDER_AT_LEAST_N]: handleCreateOrderStrategy,
  [RewardTaskType.LOGIN_ONCE]: async () => true,
};
