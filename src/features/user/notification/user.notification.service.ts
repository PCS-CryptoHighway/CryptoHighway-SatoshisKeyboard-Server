import prisma from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';
import { buildOrderBy } from '../../../utils/order-by';
import { DeliveryStatus, Prisma } from '@prisma/client';
import {
  USER_NOTIFICATION_CURSOR_DEFAULTS,
  USER_NOTIFICATION_SORT_CFG,
} from './user.notification.config';
import { prismaProblems } from '../../../utils/problems';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { UserNotificationListView } from './user.notification.types';
import { buildWhere } from '../../../utils/filter-parser';

export const getUserNotifications = async (req: ListItemRequest, userId: string) => {
  try {
    logger.debug('user.notification.get.start', { userId });
    const { query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      query,
    });
    const orderByRaw = buildOrderBy(
      sort,
      USER_NOTIFICATION_SORT_CFG,
      USER_NOTIFICATION_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.NotificationDeliveryWhereInput,
      Prisma.NotificationDeliveryGetPayload<{}>,
      UserNotificationListView
    >({
      prismaFindMany: prisma.notificationDelivery.findMany,
      sortCfg: USER_NOTIFICATION_SORT_CFG,
      cursorDefaults: USER_NOTIFICATION_CURSOR_DEFAULTS,
      where: {
        ...baseWhere,
        userId,
        status: {
          in: [DeliveryStatus.DELIVERED, DeliveryStatus.SENT, DeliveryStatus.OPENED],
        },
      },
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: notificationDelivery => ({
        id: notificationDelivery.id,
        title: notificationDelivery.title,
        body: notificationDelivery.body,
        deepLink: notificationDelivery.deepLink ?? undefined,
        imageUrl: notificationDelivery.imageUrl ?? undefined,
        sendAt: notificationDelivery.sentAt ?? undefined,
        openedAt: notificationDelivery.openedAt ?? undefined,
      }),
    });
    logger.info('user.notification.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Notifications');
  }
};
