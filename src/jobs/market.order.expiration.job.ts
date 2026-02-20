import { MarketOrderStatus, NotificationTopic } from '@prisma/client';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { sendNotificationEvent } from '../features/notification/notification.queue';
import { cancelMarketOrderBySystem } from '../features/marketplace/order/market.order.service';

const EXPIRED_ORDER_BATCH_SIZE = 100;

const buildPairLabel = (order: {
  tradePair: { baseItem: { name: string }; quoteAsset: 'USD' | 'ITEM'; quoteItem: { name: string } | null };
}) => {
  const quoteName =
    order.tradePair.quoteAsset === 'USD' ? 'USD' : order.tradePair.quoteItem?.name ?? 'ITEM';
  return `${order.tradePair.baseItem.name}/${quoteName}`;
};

export const processExpiredMarketOrders = async () => {
  const now = new Date();
  let scanned = 0;
  let cancelled = 0;
  let notified = 0;

  logger.info('marketOrder.expire.job.start', { now: now.toISOString() });

  while (true) {
    const expiredOrders = await prisma.marketOrder.findMany({
      where: {
        type: 'LIMIT',
        status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
        expiresAt: { lte: now },
      },
      include: {
        tradePair: {
          include: {
            baseItem: true,
            quoteItem: true,
          },
        },
      },
      orderBy: [{ expiresAt: 'asc' }, { createdAt: 'asc' }],
      take: EXPIRED_ORDER_BATCH_SIZE,
    });

    if (expiredOrders.length === 0) {
      break;
    }

    scanned += expiredOrders.length;

    for (const order of expiredOrders) {
      try {
        const didCancel = await cancelMarketOrderBySystem(order.id, now);
        if (!didCancel) continue;

        cancelled += 1;

        await sendNotificationEvent({
          userId: order.userId,
          topic: NotificationTopic.MARKETPLACE,
          templateKey: 'marketplace_order_expired',
          data: {
            orderId: order.id,
            pair: buildPairLabel(order),
            side: order.side,
            quantity: String(order.quantity),
            price: order.price?.toString() ?? '-',
            expiresAt: order.expiresAt?.toISOString() ?? '',
          },
        });
        notified += 1;
      } catch (error) {
        logger.error('marketOrder.expire.job.order.error', {
          orderId: order.id,
          error,
        });
      }
    }

    if (expiredOrders.length < EXPIRED_ORDER_BATCH_SIZE) {
      break;
    }
  }

  logger.info('marketOrder.expire.job.finish', {
    scanned,
    cancelled,
    notified,
  });

  return { scanned, cancelled, notified };
};
