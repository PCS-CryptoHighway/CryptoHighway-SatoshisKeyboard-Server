"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTradePairs = listTradePairs;
exports.listPairsForItem = listPairsForItem;
exports.listTradeableItems = listTradeableItems;
exports.getTradePair = getTradePair;
exports.createTradePair = createTradePair;
exports.update24hStats = update24hStats;
exports.backfillTradePairsForOwnedItems = backfillTradePairsForOwnedItems;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
/**
 * Aktif trade pair'leri listeler
 */
async function listTradePairs() {
    try {
        logger_1.default.debug('tradePair.list.start');
        // Note: Auto-seeding is now handled efficiently on-demand in store.item.service.ts 
        // when a user actually lists an item for sale. We no longer auto-seed all items here 
        // to prevent test items and unused items from cluttering the pair list.
        const pairs = await db_1.default.techNetwork.findMany({
            where: { status: client_1.TechNetworkStatus.ACTIVE },
            include: {
                baseItem: { select: { id: true, name: true, imageUrl: true } },
                quoteItem: { select: { id: true, name: true, imageUrl: true } },
            },
            orderBy: { volume24h: 'desc' },
        });
        const data = pairs.map(mapToTradePairView);
        logger_1.default.info('tradePair.list.success', { count: data.length });
        return { data };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TradePair');
    }
}
/**
 * Belirli bir item için mevcut trade pair'leri listeler
 * Base olarak seçilen item'ın hangi quote'larla eşleştiğini döner
 */
async function listPairsForItem(baseItemId) {
    try {
        logger_1.default.debug('tradePair.listForItem.start', { baseItemId });
        const pairs = await db_1.default.techNetwork.findMany({
            where: {
                baseItemId,
                status: client_1.TechNetworkStatus.ACTIVE,
            },
            include: {
                baseItem: { select: { id: true, name: true, imageUrl: true } },
                quoteItem: { select: { id: true, name: true, imageUrl: true } },
            },
            orderBy: { volume24h: 'desc' },
        });
        const data = pairs.map(mapToTradePairView);
        logger_1.default.info('tradePair.listForItem.success', { baseItemId, count: data.length });
        return { data };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TradePair');
    }
}
/**
 * Trade edilebilir benzersiz item'ları listeler
 * Aktif pair'i olan tüm unique base item'ları döner
 */
async function listTradeableItems() {
    try {
        logger_1.default.debug('tradePair.listTradeableItems.start');
        const pairs = await db_1.default.techNetwork.findMany({
            where: { status: client_1.TechNetworkStatus.ACTIVE },
            select: {
                baseItem: { select: { id: true, name: true, imageUrl: true } },
            },
            distinct: ['baseItemId'],
        });
        const data = pairs.map(p => p.baseItem);
        logger_1.default.info('tradePair.listTradeableItems.success', { count: data.length });
        return { data };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TradePair');
    }
}
/**
 * Tek bir trade pair getirir
 */
async function getTradePair(id) {
    try {
        logger_1.default.debug('tradePair.get.start', { id });
        const pair = await db_1.default.techNetwork.findUnique({
            where: { id },
            include: {
                baseItem: { select: { id: true, name: true, imageUrl: true } },
                quoteItem: { select: { id: true, name: true, imageUrl: true } },
            },
        });
        if (!pair) {
            throw new error_1.HttpError(404, 'Trade pair not found');
        }
        return mapToTradePairView(pair);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TradePair');
    }
}
/**
 * Trade pair oluşturur (Admin only)
 */
async function createTradePair(cmd) {
    try {
        logger_1.default.debug('tradePair.create.start', cmd);
        // Validate base item exists
        const baseItem = await db_1.default.item.findUnique({
            where: { id: cmd.baseItemId },
            select: { id: true, name: true, imageUrl: true },
        });
        if (!baseItem) {
            throw new error_1.HttpError(404, 'Base item not found');
        }
        // If ITEM quote, validate quote item
        let quoteItem = null;
        if (cmd.quoteAsset === 'ITEM') {
            if (!cmd.quoteItemId) {
                throw new error_1.HttpError(400, 'quoteItemId is required when quoteAsset is ITEM');
            }
            quoteItem = await db_1.default.item.findUnique({
                where: { id: cmd.quoteItemId },
                select: { id: true, name: true, imageUrl: true },
            });
            if (!quoteItem) {
                throw new error_1.HttpError(404, 'Quote item not found');
            }
        }
        const pair = await db_1.default.techNetwork.create({
            data: {
                baseItemId: cmd.baseItemId,
                quoteAsset: cmd.quoteAsset,
                quoteItemId: cmd.quoteItemId ?? null,
                minQuantity: cmd.minQuantity ?? 1,
                pricePrecision: cmd.pricePrecision ?? 2,
                status: client_1.TechNetworkStatus.ACTIVE,
            },
        });
        logger_1.default.info('tradePair.create.success', { id: pair.id });
        const isUSD = pair.quoteAsset === 'P1X';
        const usdImageUrl = 'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/items%2Fdollar.png?alt=media';
        return {
            id: pair.id,
            baseItemId: pair.baseItemId,
            baseItemName: baseItem.name,
            baseItemImageUrl: baseItem.imageUrl,
            quoteAsset: pair.quoteAsset,
            quoteItemId: pair.quoteItemId,
            quoteItemName: isUSD ? 'P1X' : (quoteItem?.name ?? null),
            quoteItemImageUrl: isUSD ? usdImageUrl : (quoteItem?.imageUrl ?? null),
            status: pair.status,
            minQuantity: pair.minQuantity,
            lastPrice: null,
            volume24h: '0',
            priceChange24h: '0',
            high24h: null,
            low24h: null,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TradePair');
    }
}
/**
 * 24 saat hacim ve fiyat değişimini günceller (Cron job ile çağrılır)
 *
 * Hesaplama yöntemi: Rolling 24h (son 24 saat)
 * - volume24h: Son 24 saatteki toplam işlem hacmi
 * - priceChange24h: Son 24 saatteki ilk ve son işlem fiyatı arasındaki % değişim
 * - high24h: Son 24 saatteki en yüksek fiyat
 * - low24h: Son 24 saatteki en düşük fiyat
 * - lastPrice: En son gerçekleşen işlemin fiyatı
 */
async function update24hStats() {
    try {
        logger_1.default.debug('tradePair.update24hStats.start');
        const now = new Date();
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const pairs = await db_1.default.techNetwork.findMany({
            where: { status: client_1.TechNetworkStatus.ACTIVE },
            select: { id: true, lastPrice: true },
        });
        let updatedCount = 0;
        for (const pair of pairs) {
            // Get trades in last 24h
            const trades = await db_1.default.marketExchange.findMany({
                where: {
                    techNetworkId: pair.id,
                    executedAt: { gte: yesterday },
                },
                orderBy: { executedAt: 'asc' },
                select: {
                    price: true,
                    totalAmount: true,
                },
            });
            // Trade yoksa sadece volume ve change'i sıfırla, high/low'u koru
            if (trades.length === 0) {
                await db_1.default.techNetwork.update({
                    where: { id: pair.id },
                    data: {
                        volume24h: new client_1.Prisma.Decimal(0),
                        priceChange24h: new client_1.Prisma.Decimal(0),
                        high24h: null,
                        low24h: null,
                    },
                });
                continue;
            }
            // Calculate volume (toplam işlem hacmi)
            const volume24h = trades.reduce((sum, t) => sum.add(t.totalAmount), new client_1.Prisma.Decimal(0));
            // Calculate price change (ilk ve son fiyat arasındaki % değişim)
            const firstPrice = trades[0].price;
            const lastPrice = trades[trades.length - 1].price;
            const priceChange = firstPrice.isZero()
                ? new client_1.Prisma.Decimal(0)
                : lastPrice.minus(firstPrice).div(firstPrice).mul(100);
            // Calculate high and low prices
            let high24h = trades[0].price;
            let low24h = trades[0].price;
            for (const trade of trades) {
                if (trade.price.gt(high24h)) {
                    high24h = trade.price;
                }
                if (trade.price.lt(low24h)) {
                    low24h = trade.price;
                }
            }
            await db_1.default.techNetwork.update({
                where: { id: pair.id },
                data: {
                    volume24h,
                    priceChange24h: priceChange,
                    lastPrice: lastPrice,
                    high24h,
                    low24h,
                },
            });
            updatedCount++;
        }
        logger_1.default.info('tradePair.update24hStats.success', {
            pairCount: pairs.length,
            updatedCount,
        });
    }
    catch (error) {
        logger_1.default.error('tradePair.update24hStats.error', { error });
        throw (0, problems_1.prismaProblems)(error, 'TradePair');
    }
}
/**
 * One-shot idempotent backfill — for every distinct itemId currently owned
 * by any user, ensure a TradePair against GOLD exists. Closes the gap for
 * pre-existing drops awarded before lfa.drop.ts started auto-creating
 * pairs at award time. Designed to run on every boot: idempotent via the
 * @@unique([baseItemId, quoteAsset, quoteItemId]) constraint, so repeat
 * boots are noop-cheap once the catalog is filled.
 */
async function backfillTradePairsForOwnedItems() {
    try {
        const goldItem = await db_1.default.item.findFirst({ where: { itemCode: 'GOLD' } });
        if (!goldItem) {
            logger_1.default.warn('tradePair.backfill.skip — GOLD item missing from DB');
            return;
        }
        const distinctItems = await db_1.default.userItem.findMany({
            select: {
                itemId: true,
                item: { select: { itemCode: true } },
            },
            distinct: ['itemId'],
        });
        let upsertedCount = 0;
        for (const ui of distinctItems) {
            if (ui.item.itemCode === 'GOLD')
                continue;
            await db_1.default.techNetwork.upsert({
                where: {
                    baseItemId_quoteAsset_quoteItemId: {
                        baseItemId: ui.itemId,
                        quoteAsset: 'ITEM',
                        quoteItemId: goldItem.id,
                    },
                },
                update: {},
                create: {
                    baseItemId: ui.itemId,
                    quoteAsset: 'ITEM',
                    quoteItemId: goldItem.id,
                    status: client_1.TechNetworkStatus.ACTIVE,
                    minQuantity: 1,
                    pricePrecision: 2,
                },
            });
            upsertedCount++;
        }
        logger_1.default.info('tradePair.backfill.success', {
            distinctOwnedItems: distinctItems.length,
            upsertedCount,
        });
    }
    catch (error) {
        logger_1.default.error('tradePair.backfill.error', { error });
    }
}
function mapToTradePairView(pair) {
    const isUSD = pair.quoteAsset === 'P1X';
    const usdImageUrl = 'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/items%2Fdollar.png?alt=media';
    return {
        id: pair.id,
        baseItemId: pair.baseItemId,
        baseItemName: pair.baseItem.name,
        baseItemImageUrl: pair.baseItem.imageUrl,
        quoteAsset: pair.quoteAsset,
        quoteItemId: pair.quoteItemId,
        quoteItemName: isUSD ? 'P1X' : (pair.quoteItem?.name ?? null),
        quoteItemImageUrl: isUSD ? usdImageUrl : (pair.quoteItem?.imageUrl ?? null),
        status: pair.status,
        minQuantity: pair.minQuantity,
        lastPrice: pair.lastPrice?.toString() ?? null,
        volume24h: pair.volume24h.toString(),
        priceChange24h: pair.priceChange24h.toString(),
        high24h: pair.high24h?.toString() ?? null,
        low24h: pair.low24h?.toString() ?? null,
    };
}
//# sourceMappingURL=trade.pair.service.js.map