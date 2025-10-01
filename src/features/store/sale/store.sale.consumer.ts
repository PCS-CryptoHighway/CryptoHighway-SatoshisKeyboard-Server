import logger from '../../../core/config/logger';
import { onPurchaseCompleted } from '../item/store.item.event';
import { createStoreSale } from './store.sale.service';

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));

function isPrismaUniqueErr(e: any) {
  return e?.code === 'P2002';
}

export async function withBackoff(run: () => Promise<void>, attempts = 7, base = 2000) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await run();
      return; // success
    } catch (err: any) {
      if (isPrismaUniqueErr(err)) {
        logger.warn('storeSale.create.duplicate'); // idempotent: başarı say
        return;
      }
      logger.warn('storeSale.create.retry', { attempt: i, err });

      if (i === attempts) {
        logger.error('storeSale.create.giveup', { err });
        return;
      }
      const wait = base * 2 ** (i - 1) + Math.floor(Math.random() * base);
      await sleep(wait);
    }
  }
}

export function initStoreSalesConsumer() {
  if ((globalThis as any).__salesConsumerInited) return;
  (globalThis as any).__salesConsumerInited = true;

  onPurchaseCompleted(payload => {
    void withBackoff(async () => {
      await createStoreSale(payload); // return değeri yok sayılıyor
    });
  });
}
