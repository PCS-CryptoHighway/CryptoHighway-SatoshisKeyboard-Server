"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withBackoff = withBackoff;
exports.initStoreBidsCleanupConsumer = initStoreBidsCleanupConsumer;
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const db_1 = __importDefault(require("../../../core/config/db"));
const store_item_event_1 = require("../item/store.item.event");
const wallet_service_1 = require("../../wallet/wallet.service");
const library_1 = require("@prisma/client/runtime/library");
const sleep = (ms) => new Promise(res => setTimeout(res, ms));
function isPrismaUniqueErr(e) {
    return e?.code === 'P2002';
}
// Aynı backoff kalıbını kullan
async function withBackoff(run, attempts = 7, base = 2000) {
    for (let i = 1; i <= attempts; i++) {
        try {
            await run();
            return;
        }
        catch (err) {
            if (isPrismaUniqueErr(err)) {
                logger_1.default.warn('storeBid.cleanup.duplicate'); // idempotent say
                return;
            }
            logger_1.default.warn('storeBid.cleanup.retry', { attempt: i, err: String(err?.message ?? err) });
            if (i === attempts) {
                logger_1.default.error('storeBid.cleanup.giveup', { err: String(err?.message ?? err) });
                return;
            }
            const wait = base * 2 ** (i - 1) + Math.floor(Math.random() * base);
            await sleep(wait);
        }
    }
}
async function cancelAllOpenBidsForItem(storeItemId) {
    // Açık sayılan statüler
    const OPEN_STATUSES = [
        client_1.StoreItemBidStatus.PLACED,
        client_1.StoreItemBidStatus.PENDING,
    ];
    // Eğer şemanda SOLDOUT yoksa CANCELLED kullan:
    const TARGET_STATUS = client_1.StoreItemBidStatus.SOLDOUT;
    await db_1.default.$transaction(async (tx) => {
        // 1) Hedeflenecek açık bid’leri çek
        const bids = await tx.storeItemBid.findMany({
            where: { storeItemId, status: { in: OPEN_STATUSES } },
            select: {
                id: true,
                bidderId: true,
                bid: true, // Decimal
                currency: true, // örn: 'USD' | 'PCS'
            },
        });
        if (bids.length === 0) {
            logger_1.default.info('storeBid.cleanup.skip', { storeItemId, reason: 'no_open_bids' });
            return;
        }
        // 2) İlgili bid’leri kapat
        const ids = bids.map(b => b.id);
        const res = await tx.storeItemBid.updateMany({
            where: { id: { in: ids }, status: { in: OPEN_STATUSES } },
            data: { status: TARGET_STATUS },
        });
        // 3) (bidderId, currency) bazında grupla ve rezervleri serbest bırak
        const grouped = new Map();
        for (const b of bids) {
            const key = `${b.bidderId}::${b.currency}`;
            const prev = grouped.get(key);
            if (prev) {
                prev.amount = prev.amount.plus(b.bid);
            }
            else {
                grouped.set(key, { userId: b.bidderId, currency: b.currency, amount: new library_1.Decimal(b.bid) });
            }
        }
        for (const g of grouped.values()) {
            await (0, wallet_service_1.releaseFunds)(tx, {
                userId: g.userId,
                currency: g.currency,
                amount: g.amount,
            });
        }
        logger_1.default.info('storeBid.cleanup.updated', {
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
function initStoreBidsCleanupConsumer() {
    const g = globalThis;
    if (g.__bidsCleanupConsumerInited)
        return;
    g.__bidsCleanupConsumerInited = true;
    logger_1.default.info('bidsCleanupConsumer.init');
    (0, store_item_event_1.onPurchaseCompleted)(({ storeItemId }) => {
        logger_1.default.debug('bidsCleanupConsumer.received', { storeItemId });
        void withBackoff(async () => {
            await cancelAllOpenBidsForItem(storeItemId);
            logger_1.default.info('bidsCleanupConsumer.done', { storeItemId });
        });
    });
}
//# sourceMappingURL=store.item.consumer.js.map