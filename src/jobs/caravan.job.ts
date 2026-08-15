import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { CaravanItemStatus } from '@prisma/client';
import { resolveCaravanItemStatus } from '../features/caravan/item/caravan.item.status';

/**
 * Caravan item statülerini tarihlerine göre normalize eder.
 * CANCELED kayıtlar korunur.
 *
 * W8 (2026-08-15) — BAŞ-HATTI TIKANMASI KAPANDI (N-26/update24hStats'ın
 * ikizi): döngü tek dış try içindeydi; ZEHİRLİ TEK item (ör. eşzamanlı
 * silinme/FK yarışı) sonraki tüm item'ların statü geçişini süresiz
 * düşürüyordu. Şimdi her item kendi kapsülünde — biri düşerse sayılır ve
 * kalanlar işlenmeye devam eder. Statü zaten salt tarihten türediği için
 * (resolveCaravanItemStatus) yeniden koşmak idempotenttir: kaçan geçiş
 * bir sonraki 5 dk turunda kendiliğinden kapanır.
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
    let failed = 0;

    for (const item of items) {
      try {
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
      } catch (itemError) {
        failed += 1;
        logger.error('caravan.job.item.error', { itemId: item.id, error: itemError });
      }
    }

    logger.info('caravan.job.finish', {
      total: items.length,
      activated,
      scheduled,
      expired,
      failed,
    });

    return {
      total: items.length,
      activated,
      scheduled,
      expired,
      failed,
    };
  } catch (error) {
    logger.error('caravan.job.error', { error });
    throw error;
  }
};
