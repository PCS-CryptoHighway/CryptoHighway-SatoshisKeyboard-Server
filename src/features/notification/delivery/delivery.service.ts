import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import prisma from '../../../core/config/db';
import {
  createManyNotificationDeliveriesCommandSchema,
  createNotificationDeliveryCommandSchema,
} from './delivery.schema';
import logger from '../../../core/config/logger';
import { ListItemRequest } from '../../../core/types/schema';
import { buildWhere } from '../../../utils/filter-parser';
import { buildOrderBy } from '../../../utils/deployment-by';
import {
  NOTIFICATION_DELIVERY_SORT_CFG,
  NOTIFICATION_DELIVERY_CURSOR_DEFAULTS,
} from './delivery.config';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { hasRole } from '../../../core/services/permission.service';
import { getSecureContext } from '../../../core/config/context';
import { DeliveryStatus, NotificationDelivery, Prisma } from '@prisma/client';
import { NotificationList, NotificationListUser } from './delivery.types';
import { zilMetniSec, type ZilDili } from './delivery.text-by-lang';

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

/**
 * `dil` = okuyanın o istekteki dili (`req.locale`, `resolveLocale.ts`). X309 · KARAR 166 K2:
 * oyuncu görünümü `title / body`'yi `textByLang[dil]` → `textByLang.en` → saklı metinden seçer;
 * yanıt biçimi aynı (yeni alan yok). Admin görünümü ham kalır.
 */
export const getNotificationsDeliveryList = async (req: ListItemRequest, dil: ZilDili) => {
  try {
    const { query, cursor, limit, sort } = req.query;

    const isAdmin = hasRole('ADMIN');

    const userId = getSecureContext()?.userId;

    const baseWhere: Prisma.NotificationDeliveryWhereInput = isAdmin
      ? buildWhere({ query, searchFields: ['title', 'body', 'userId'] })
      : {
          ...buildWhere({ query }),
          userId: userId,
          status: DeliveryStatus.SENT,
        };

    const orderByRaw = buildOrderBy(
      sort,
      NOTIFICATION_DELIVERY_SORT_CFG,
      NOTIFICATION_DELIVERY_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const select = isAdmin
      ? undefined
      : {
          id: true,
          title: true,
          body: true,
          textByLang: true,
          deepLink: true,
          imageUrl: true,
          sentAt: true,
          openedAt: true,
          topic: true,
        };

    const mapRow = isAdmin
      ? (row: NotificationDelivery) => row
      : (row: Partial<NotificationDelivery>): NotificationListUser => ({
          id: row.id!,
          ...zilMetniSec({ title: row.title!, body: row.body!, textByLang: row.textByLang }, dil),
          deepLink: row.deepLink,
          imageUrl: row.imageUrl,
          sentAt: row.sentAt,
          openedAt: row.openedAt,
          topic: row.topic,
        });
    const result = await listWithCursorKeyset<
      Prisma.NotificationDeliveryWhereInput,
      any,
      NotificationList
    >({
      prismaFindMany: prisma.notificationDelivery.findMany,
      sortCfg: NOTIFICATION_DELIVERY_SORT_CFG,
      cursorDefaults: NOTIFICATION_DELIVERY_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      select,
      mapRow: mapRow,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationDelivery');
  }
};

export const markNotificationAsRead = async (deliveryId: string) => {
  try {
    const context = getSecureContext();
    const userId = context?.userId;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const result = await prisma.notificationDelivery.updateMany({
      where: {
        id: deliveryId,
        userId: userId,
      },
      data: {
        openedAt: new Date(),
      },
    });
    if (result.count === 0) {
      throw new HttpError(404, 'Notification not found or does not belong to user');
    }
    logger.info('notification.delivery.markRead.success', { deliveryId, userId });
    return { success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationDelivery');
  }
};

export const markAllNotificationsAsRead = async () => {
  try {
    const context = getSecureContext();
    const userId = context?.userId;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const result = await prisma.notificationDelivery.updateMany({
      where: {
        userId: userId,
        openedAt: null,
        status: DeliveryStatus.SENT,
      },
      data: {
        openedAt: new Date(),
      },
    });
    logger.info('notification.delivery.markAllRead.success', { userId, count: result.count });
    return { count: result.count, success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationDelivery');
  }
};

export const deleteAllNotifications = async () => {
  try {
    const context = getSecureContext();
    const userId = context?.userId;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const result = await prisma.notificationDelivery.deleteMany({
      where: {
        userId: userId,
      },
    });
    logger.info('notification.delivery.deleteAll.success', { userId, count: result.count });
    return { count: result.count, success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationDelivery');
  }
};

export const getUnreadNotificationCount = async () => {
  try {
    const context = getSecureContext();
    const userId = context?.userId;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const count = await prisma.notificationDelivery.count({
      where: {
        userId: userId,
        openedAt: null,
        status: DeliveryStatus.SENT,
      },
    });
    return { count };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationDelivery');
  }
};
