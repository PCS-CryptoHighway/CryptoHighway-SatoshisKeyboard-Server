import logger from '../../../core/config/logger';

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

/**
 * ── ÖLÜ TEMİZLEYİCİ SÖKÜLDÜ (2026-09-10) ─────────────────────────────────
 *
 * Burada `cancelAllOpenBidsForItem` + `initStoreBidsCleanupConsumer` vardı:
 * purchase-completed olayında `StoreItemBid` tablosundaki açık teklifleri
 * SOLDOUT'a çekip rezervleri serbest bırakıyordu. Ölçüldü: o tabloya src/
 * altında yazan TEK üretici yok (split-brain düzeltmesinden beri teklif =
 * order-book BUY LIMIT emri, `bidStoreItem` → `createMarketDeployment`).
 * Consumer her satışta ölü tabloyu okuyup `no_open_bids` basıyordu — kod
 * "var"dı, koruma YOKTU. Order-book modelinde bir BUY emri belirli bir
 * ilana bağlı değildir (aynı `techNetworkId` için sonraki ilanla eşleşir);
 * dolayısıyla "satışta kaybeden teklifleri kapat" diye bir semantik de yok.
 *
 * KALAN ÜRÜN KARARI (bu dosyanın değil): `bidStoreItem` emre `expiresAt`
 * koymuyor → BUY emri ve rezerve P1X oyuncu iptal edene kadar açık kalır.
 * Ölçümü ve kararı hüküm defterinde (`motor:store-buy-bid-miras-kirmizi`).
 *
 * `withBackoff` KALDI — `tests/store/with-backoff-terminal.test.ts` ve
 * `tests/purchase/loot-box-yasagi.test.ts` onu kullanıyor.
 */
