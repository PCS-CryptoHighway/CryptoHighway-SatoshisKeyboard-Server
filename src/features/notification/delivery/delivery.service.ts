import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import prisma from '../../../core/config/db';
import {
  createManyNotificationDeliveriesCommandSchema,
  createNotificationDeliveryCommandSchema,
} from './delivery.schema';
import { NotificationDelivery } from '@prisma/client';
import logger from '../../../core/config/logger';

export const createNotificationDelivery = async (data: unknown) => {
  try {
    logger.debug('notification.delivery.create.start', { data });
    const parsed = validate(createNotificationDeliveryCommandSchema, data);
    const result = await prisma.notificationDelivery.create({
      data: parsed,
    });
    logger.info('notification.delivery.create.success', { deliveryId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationDelivery');
  }
};

export const createManyDeliveries = async (data: unknown) => {
  try {
    logger.debug('notification.delivery.create.start', { data });
    const parsed = validate(createManyNotificationDeliveriesCommandSchema, data);
    const result = await prisma.notificationDelivery.createMany({
      data: parsed,
    });
    logger.info('notification.delivery.create.success', { count: result.count });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationDelivery');
  }
};
