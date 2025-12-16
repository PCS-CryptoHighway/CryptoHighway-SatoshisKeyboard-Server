import { Worker, Job } from 'bullmq';
import { bullmqConnection } from '../core/config/bullmq';
import logger from '../core/config/logger';
import { sendNotification } from '../features/notification/notification.service';
import {
  NotificationEventPayload,
  NOTIFICATION_QUEUE_NAME,
} from '../features/notification/notification.queue';
import { publisher } from '../core/config/redis';

export const NOTIFICATION_CHANNEL = 'notifications:new';

export interface NotificationWsPayload {
  userId: string;
  type: 'NEW_NOTIFICATION';
  topic: string;
  templateKey: string;
}

export class NotificationEventWorker {
  private worker: Worker | null = null;

  public async start() {
    if (this.worker) return;

    logger.info('[NotificationEventWorker] starting...');

    this.worker = new Worker<NotificationEventPayload>(
      NOTIFICATION_QUEUE_NAME,
      async (job: Job<NotificationEventPayload>) => {
        logger.debug(`[NotificationEventWorker] processing job ${job.id}`);
        await sendNotification(job.data);

        const wsPayload: NotificationWsPayload = {
          userId: job.data.userId,
          type: 'NEW_NOTIFICATION',
          topic: job.data.topic,
          templateKey: job.data.templateKey,
        };

        publisher
          .publish(NOTIFICATION_CHANNEL, JSON.stringify(wsPayload))
          .then(() => {
            logger.debug(
              `[NotificationEventWorker] published notification to channel ${NOTIFICATION_CHANNEL}`,
            );
          })
          .catch(err => {
            logger.error(
              `[NotificationEventWorker] failed to publish notification to channel ${NOTIFICATION_CHANNEL}`,
              { error: err },
            );
          });
      },
      {
        connection: bullmqConnection,
        concurrency: 10,
        autorun: true,
      },
    );

    this.worker.on('completed', job => {
      logger.debug(`[NotificationEventWorker] job ${job.id} completed`);
    });

    this.worker.on('failed', (job, err) => {
      logger.error(`[NotificationEventWorker] job ${job?.id} failed`, { error: err });
    });

    this.worker.on('error', err => {
      logger.error('[NotificationEventWorker] worker error', { error: err });
    });
  }

  public async stop() {
    if (!this.worker) return;
    await this.worker.close();
    this.worker = null;
    logger.info('[NotificationEventWorker] stopped.');
  }
}
