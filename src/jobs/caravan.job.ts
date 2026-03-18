import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { CaravanItemStatus } from '@prisma/client';
import { resolveCaravanItemStatus } from '../features/caravan/item/caravan.item.status';

/**
 * Caravan item statülerini tarihlerine göre normalize eder.
 * CANCELED kayýtlar korunur.
 */
export const processCaravanStatusUpdates = async () => {
  const now = new Date();
  logger.info('caravan.job.start', { now: now.toISOString() });

  try {
    const items = await prisma.caravanItem.findMany({
      where: {
        status: {
          not: CaravanItemStatus.CANCELED,
        },
      },
      select: {
        id: true,
        status: true,
        startsAt: true,
        endsAt: true,
      },
    });

    let activated = 0;
    let scheduled = 0;
    let expired = 0;

    for (const item of items) {
      const nextStatus = resolveCaravanItemStatus({
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        now,
      });

      if (nextStatus === item.status) {
        continue;
      }

      await prisma.caravanItem.update({
        where: { id: item.id },
        data: { status: nextStatus },
      });

      if (nextStatus === CaravanItemStatus.ACTIVE) {
        activated += 1;
      } else if (nextStatus === CaravanItemStatus.SCHEDULED) {
        scheduled += 1;
      } else if (nextStatus === CaravanItemStatus.ENDED) {
        expired += 1;
      }
    }

    logger.info('caravan.job.finish', {
      total: items.length,
      activated,
      scheduled,
      expired,
    });

    return {
      total: items.length,
      activated,
      scheduled,
      expired,
    };
  } catch (error) {
    logger.error('caravan.job.error', { error });
    throw error;
  }
};
