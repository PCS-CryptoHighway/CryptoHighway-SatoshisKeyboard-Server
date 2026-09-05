import { GameCurrency, StoreItemBidStatus, MemoryCoreTransactionType } from '@prisma/client';
import logger from '../../../core/config/logger';
import prisma from '../../../core/config/db';
import { onPurchaseCompleted } from '../item/store.item.event';
import { releaseFunds } from '../../memoryCore/memoryCore.service';
import { Decimal } from '@prisma/client/runtime/library';

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));
function isPrismaUniqueErr(e: any) {
  return e?.code === 'P2002';
}
/** P2003 (FK yok) TERMİNAL — yeniden denemenin anlamı yok (2026-09-05, 20.22; sale consumer ile aynı). */
export function isTerminalErr(e: any) {
  return e?.code === 'P2003';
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
      if (isTerminalErr(err)) {
        logger.warn('storeBid.cleanup.terminal', { attempt: i, code: err?.code });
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

async function cancelAllOpenBidsForItem(storeItemId: string) {
  // Açık sayılan statüler
  const OPEN_STATUSES: StoreItemBidStatus[] = [
    StoreItemBidStatus.PLACED,
    StoreItemBidStatus.PENDING,
  ];

  // Eğer şemanda SOLDOUT yoksa CANCELLED kullan:
  const TARGET_STATUS = StoreItemBidStatus.SOLDOUT;

  await prisma.$transaction(async tx => {
    // 1) Hedeflenecek açık bid’leri çek
    const bids = await tx.storeItemBid.findMany({
      where: { storeItemId, status: { in: OPEN_STATUSES } },
      select: {
        id: true,
        bidderId: true,
        bid: true, // Decimal
        currency: true, // örn: 'P1X' | 'GOLD'
      },
    });

    if (bids.length === 0) {
      logger.info('storeBid.cleanup.skip', { storeItemId, reason: 'no_open_bids' });
      return;
    }

    // 2) İlgili bid’leri kapat
    const ids = bids.map(b => b.id);
    const res = await tx.storeItemBid.updateMany({
      where: { id: { in: ids }, status: { in: OPEN_STATUSES } },
      data: { status: TARGET_STATUS },
    });

    // 3) (bidderId, currency) bazında grupla ve rezervleri serbest bırak
    const grouped = new Map<string, { userId: string; currency: GameCurrency; amount: Decimal }>();

    for (const b of bids) {
      const key = `${b.bidderId}::${b.currency}`;
      const prev = grouped.get(key);
      if (prev) {
        prev.amount = prev.amount.plus(b.bid);
      } else {
        grouped.set(key, { userId: b.bidderId, currency: b.currency, amount: new Decimal(b.bid) });
      }
    }

    for (const g of grouped.values()) {
      await releaseFunds(
        tx,
        {
          userId: g.userId,
          amount: g.amount,
        },
        {
          type: MemoryCoreTransactionType.RELEASE,
          referenceType: 'STORE_BID_CLEANUP',
          referenceId: storeItemId,
          description: 'Store item closed — losing bid reservation released',
        },
      );
    }

    logger.info('storeBid.cleanup.updated', {
      storeItemId,
      affected: res.count,
      toStatus: TARGET_STATUS,
      groups: grouped.size,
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
