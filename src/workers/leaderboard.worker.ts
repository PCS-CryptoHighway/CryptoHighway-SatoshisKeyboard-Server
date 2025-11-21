import logger from '../core/config/logger';
import {
  LEADERBOARD_QUEUE_NAME,
  LeaderboardJobPayload,
} from '../features/leaderboard/leaderboard.queue';
import { Worker, Job } from 'bullmq';
import { bullmqConnection } from '../core/config/bullmq';
import { handleLeaderboardJob } from '../features/leaderboard/leaderboard.handler';

export class LeaderboardWorker {
  private worker: Worker<LeaderboardJobPayload> | null = null;

  public async start() {
    if (this.worker) return;

    logger.info('[LeaderboardWorker] starting...');

    this.worker = new Worker<LeaderboardJobPayload>(
      LEADERBOARD_QUEUE_NAME,
      async (job: Job<LeaderboardJobPayload>) => {
        logger.debug(`[LeaderboardWorker] processing job ${job.id}`, {
          kind: job.data.kind,
          userId: job.data.userId,
        });
        await handleLeaderboardJob(job.data);
      },
      {
        connection: bullmqConnection,
        concurrency: 10,
        autorun: true,
      },
    );

    this.worker.on('completed', job => {
      logger.debug(`[LeaderboardWorker] job ${job.id} completed`);
    });

    this.worker.on('failed', (job, err) => {
      logger.error(`[LeaderboardWorker] job ${job?.id} failed`, { error: err });
    });

    this.worker.on('error', err => {
      logger.error('[LeaderboardWorker] worker error', { error: err });
    });
  }

  public async stop() {
    if (!this.worker) return;
    await this.worker.close();
    this.worker = null;
    logger.info('[LeaderboardWorker] stopped.');
  }
}
