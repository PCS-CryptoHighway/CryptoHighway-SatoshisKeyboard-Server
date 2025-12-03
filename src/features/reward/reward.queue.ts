import { Queue } from 'bullmq';
import { bullmqConnection } from '../../core/config/bullmq';
import logger from '../../core/config/logger';
import { RewardEventPayload } from './reward.types';

export const REWARD_QUEUE_NAME = 'reward-event-queue';

export const rewardQueue = new Queue<RewardEventPayload>(REWARD_QUEUE_NAME, {
  connection: bullmqConnection,
  defaultJobOptions: {
    attempts: 5,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: true,
    removeOnFail: 1000,
  },
});

export const sendRewardEvent = async (payload: RewardEventPayload) => {
  logger.info('reward.sendEvent', { payload });
  return rewardQueue.add('reward-event', payload);
};


