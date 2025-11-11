import { NotificationDelivery } from '@prisma/client';

export type NotificationListUser = {
  id: string;
  title: string;
  body: string;
  deepLink?: string | null;
  imageUrl?: string | null;
  sentAt?: Date | null;
  openedAt?: Date | null;
};

export type NotificationListAdmin = NotificationDelivery;

export type NotificationList = NotificationListUser | NotificationListAdmin;
