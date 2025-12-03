import { Worker, Job } from 'bullmq';
import { bullmqConnection } from '../core/config/bullmq';
import logger from '../core/config/logger';
import { REWARD_QUEUE_NAME } from '../features/reward/reward.queue';
import { RewardEventPayload } from '../features/reward/reward.types';
import { handleRewardEvent } from '../features/reward/reward.service';

export class RewardWorker {
  private worker: Worker | null = null;

  public async start() {
    if (this.worker) return;

    logger.info('[RewardWorker] starting...');

    this.worker = new Worker<RewardEventPayload>(
      REWARD_QUEUE_NAME,
      async (job: Job<RewardEventPayload>) => {
        logger.debug(`[RewardWorker] processing job ${job.id}`, { payload: job.data });
        await handleRewardEvent(job.data);
      },
      {
        connection: bullmqConnection,
        concurrency: 10,
        autorun: true,
      },
    );

    this.worker.on('completed', job => {
      logger.debug(`[RewardWorker] job ${job.id} completed`);
    });

    this.worker.on('failed', (job, err) => {
      logger.error(`[RewardWorker] job ${job?.id} failed`, { error: err });
    });

    this.worker.on('error', err => {
      logger.error('[RewardWorker] worker error', { error: err });
    });
  }

  public async stop() {
    if (!this.worker) return;
    await this.worker.close();
    this.worker = null;
    logger.info('[RewardWorker] stopped.');
  }
}


