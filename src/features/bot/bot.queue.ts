import { Queue } from 'bullmq';
import { bullmqConnection } from '../../core/config/bullmq';

export const BOT_QUEUE_NAME = 'bot-trading';

/**
 * Bot trading queue for scheduled execution
 */
let botQueue: Queue | null = null;

export function getBotQueue(): Queue {
  if (!botQueue) {
    botQueue = new Queue(BOT_QUEUE_NAME, {
      connection: bullmqConnection,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: 1, // No retry - bots will run again on next schedule
      },
    });
  }
  return botQueue;
}

/**
 * Job types for bot queue
 */
export interface BotJobData {
  type: 'RUN_ALL_BOTS' | 'RUN_SINGLE_BOT';
  botId?: string;
}

/**
 * Enqueue a bot execution job
 */
export async function enqueueBotExecution(data: BotJobData): Promise<void> {
  const queue = getBotQueue();
  await queue.add(data.type, data, {
    jobId: `${data.type}_${Date.now()}`,
  });
}
