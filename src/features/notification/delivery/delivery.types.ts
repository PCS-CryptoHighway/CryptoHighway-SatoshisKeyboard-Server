import { NotificationDelivery, NotificationTopic } from '@prisma/client';

export type NotificationListUser = {
  id: string;
  title: string;
  body: string;
  deepLink?: string | null;
  imageUrl?: string | null;
  sentAt?: Date | null;
  openedAt?: Date | null;
  topic?: NotificationTopic | null;
};

export type NotificationListAdmin = NotificationDelivery;

export type NotificationList = NotificationListUser | NotificationListAdmin;
