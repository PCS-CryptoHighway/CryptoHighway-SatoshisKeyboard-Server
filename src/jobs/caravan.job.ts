import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { CaravanItemStatus } from '@prisma/client';

/**
 * Caravan item'larının statülerini tarihlerine göre günceller.
 * 1. Başlangıç zamanı gelen 'SCHEDULED' item'ları 'ACTIVE' yapar.
 * 2. Bitiş zamanı geçen 'ACTIVE' item'ları 'ENDED' yapar.
 */
export const processCaravanStatusUpdates = async () => {
  const now = new Date();
  logger.info('caravan.job.start', { now: now.toISOString() });
  try {
    const activationResult = await prisma.caravanItem.updateMany({
      where: {
        status: CaravanItemStatus.SCHEDULED,
        startsAt: {
          lte: now,
        },
      },
      data: {
        status: CaravanItemStatus.ACTIVE,
      },
    });
    if (activationResult.count > 0) {
      logger.info('caravan.job.activate.success', {
        count: activationResult.count,
      });
    }
    const expirationResult = await prisma.caravanItem.updateMany({
      where: {
        status: CaravanItemStatus.ACTIVE,
        endsAt: {
          lte: now,
        },
      },
      data: {
        status: CaravanItemStatus.ENDED,
      },
    });
    if (expirationResult.count > 0) {
      logger.info('caravan.job.expire.success', {
        count: expirationResult.count,
      });
    }
    logger.info('caravan.job.finish', {
      activated: activationResult.count,
      expired: expirationResult.count,
    });
    return {
      activated: activationResult.count,
      expired: expirationResult.count,
    };
  } catch (error) {
    logger.error('caravan.job.error', { error });
  }
};
