import { Queue } from 'bullmq';
import { NotificationTopic } from '@prisma/client';
import { bullmqConnection } from '../../core/config/bullmq';
import logger from '../../core/config/logger';

export const NOTIFICATION_QUEUE_NAME = 'notification-event-queue';

export type NotificationEventPayload = {
  userId: string;
  topic: NotificationTopic;
  templateKey: string;
  data?: Record<string, string>;
  titleOverride?: string;
  bodyOverride?: string;
  deepLinkOverride?: string;
  imageUrlOverride?: string;
};

export const notificationQueue = new Queue<NotificationEventPayload>(NOTIFICATION_QUEUE_NAME, {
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

export const sendNotificationEvent = async (payload: NotificationEventPayload) => {
  logger.info('sendNotificationEvent', { payload });
  return notificationQueue.add('send-notification', payload);
};

export const sendNotificationEventBulk = async (payloads: NotificationEventPayload[]) => {
  logger.info(`sendNotificationEventBulk - queueing ${payloads.length} notifications`);
  const jobs = payloads.map(payload => ({
    name: 'send-notification',
    data: payload,
  }));
  return notificationQueue.addBulk(jobs);
};
