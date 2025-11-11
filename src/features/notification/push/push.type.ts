import { NotificationDelivery } from '@prisma/client';

export type DeliveryWithToken = {
  token: string;
} & NotificationDelivery;
