import { Worker, Job, UnrecoverableError } from 'bullmq';
import { bullmqConnection } from '../core/config/bullmq';
import logger from '../core/config/logger';
import { REWARD_QUEUE_NAME } from '../features/reward/reward.queue';
import { RewardEventPayload } from '../features/reward/reward.types';
import { handleRewardEvent } from '../features/reward/reward.service';

/**
 * X373 — `failed` olayı BullMQ'da HER düşen denemede gelir (job.moveToFailed →
 * attemptsMade +1 → emit). Yeniden denenecek deneme beklenen bir hâldir →
 * `warn`; yalnız SON deneme (deneme hakkı bitti ya da `UnrecoverableError`,
 * BullMQ `shouldRetryJob` ile aynı ölçü) `error`. Hata sınıfı, deneme sayısı
 * ve bekleme değişmez; yalnız kayıt düzeyi.
 */
export const odulIsiSonDenemeMi = (job: Job | undefined, err: Error): boolean =>
  !job ||
  err instanceof UnrecoverableError ||
  err?.name === 'UnrecoverableError' ||
  job.attemptsMade >= (job.opts.attempts ?? 1);

export const odulIsiBasarisizKaydi = (job: Job | undefined, err: Error) => {
  if (odulIsiSonDenemeMi(job, err)) {
    logger.error(`[RewardWorker] job ${job?.id} failed`, { error: err });
    return;
  }
  logger.warn(`[RewardWorker] job ${job?.id} attempt failed, will retry`, {
    attemptsMade: job?.attemptsMade,
    attempts: job?.opts.attempts,
    error: err,
  });
};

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

    this.worker.on('failed', odulIsiBasarisizKaydi);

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


