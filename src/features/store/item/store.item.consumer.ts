import { StoreItemBidStatus } from '@prisma/client';
import logger from '../../../core/config/logger';
import prisma from '../../../core/config/db';
import { onPurchaseCompleted } from '../item/store.item.event';

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));
function isPrismaUniqueErr(e: any) {
  return e?.code === 'P2002';
}

// Aynı backoff kalıbını kullan
export async function withBackoff(run: () => Promise<void>, attempts = 7, base = 2000) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await run();
      return;
    } catch (err: any) {
      if (isPrismaUniqueErr(err)) {
        logger.warn('storeBid.cleanup.duplicate'); // idempotent say
        return;
      }
      logger.warn('storeBid.cleanup.retry', { attempt: i, err: String(err?.message ?? err) });
      if (i === attempts) {
        logger.error('storeBid.cleanup.giveup', { err: String(err?.message ?? err) });
        return;
      }
      const wait = base * 2 ** (i - 1) + Math.floor(Math.random() * base);
      await sleep(wait);
    }
  }
}

/**
 * Bir StoreItem satıldıktan sonra o ürüne ait tüm "açık" teklifleri kapat.
 * Hedef durum: CANCELLED (veya sisteminde "EXPIRED" tercih ediyorsan oraya çek).
 */
async function cancelAllOpenBidsForItem(storeItemId: string) {
  // Açık saydığın statüler (kendi enum’unu genişletiyorsan burayı düzenle)
  const OPEN_STATUSES: StoreItemBidStatus[] = [
    StoreItemBidStatus.PLACED,
    StoreItemBidStatus.PENDING,
  ];

  await prisma.$transaction(async tx => {
    // İyimser kilit: sadece açık olanları etkiler
    const res = await tx.storeItemBid.updateMany({
      where: {
        storeItemId,
        status: { in: OPEN_STATUSES },
      },
      data: {
        status: StoreItemBidStatus.SOLDOUT,
      },
    });

    logger.info('storeBid.cleanup.updated', {
      storeItemId,
      affected: res.count,
      toStatus: StoreItemBidStatus.SOLDOUT,
    });
  });
}

/**
 * Purchase event’ini dinleyip cleanup yapan consumer
 */
export function initStoreBidsCleanupConsumer() {
  const g = globalThis as any;
  if (g.__bidsCleanupConsumerInited) return;
  g.__bidsCleanupConsumerInited = true;

  logger.info('bidsCleanupConsumer.init');

  onPurchaseCompleted(({ storeItemId }) => {
    logger.debug('bidsCleanupConsumer.received', { storeItemId });
    void withBackoff(async () => {
      await cancelAllOpenBidsForItem(storeItemId);
      logger.info('bidsCleanupConsumer.done', { storeItemId });
    });
  });
}
