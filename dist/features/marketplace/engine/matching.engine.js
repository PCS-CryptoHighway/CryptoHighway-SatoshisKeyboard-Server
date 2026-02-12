"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchOrder = matchOrder;
exports.calculateQuote = calculateQuote;
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../../core/config/logger"));
/**
 * Order Book'tan karşı emirleri bulur ve eşleştirir.
 * Optimistic Concurrency Control ile çakışma önlenir.
 *
 * Batch Processing: Tek seferde en fazla 'limit' kadar emirle eşleşir.
 *
 * @param tx Prisma transaction
 * @param order Yeni oluşturulan emir
 * @param tradePair İşlem çifti
 * @param limit Tek seferde işlenecek maksimum emir sayısı (Default: 50)
 */
async function matchOrder(tx, order, tradePair, limit = 50) {
    const oppositeSide = order.side === 'BUY' ? 'SELL' : 'BUY';
    logger_1.default.debug('matching.engine.start', {
        orderId: order.id,
        side: order.side,
        remainingQty: order.remainingQty,
    });
    // Price filter: BUY için ucuz olanları al, SELL için pahalı olanları sat
    const priceFilter = order.type === 'LIMIT' && order.price
        ? order.side === 'BUY'
            ? { price: { lte: order.price } } // Alıcı: Emir fiyatından düşük veya eşit
            : { price: { gte: order.price } } // Satıcı: Emir fiyatından yüksek veya eşit
        : {}; // MARKET order için tüm fiyatlar
    // Karşı emirleri bul (en iyi fiyattan başlayarak)
    const oppositeOrders = await tx.marketOrder.findMany({
        where: {
            tradePairId: order.tradePairId,
            side: oppositeSide,
            status: { in: [client_1.MarketOrderStatus.OPEN, client_1.MarketOrderStatus.PARTIAL] },
            remainingQty: { gt: 0 },
            ...priceFilter,
        },
        orderBy: [
            // BUY için: En düşük fiyattan başla (best ask)
            // SELL için: En yüksek fiyattan başla (best bid)
            { price: order.side === 'BUY' ? 'asc' : 'desc' },
            { createdAt: 'asc' }, // Aynı fiyatta önce gelen önce eşleşir (FIFO)
        ],
        take: limit, // Batch limiti
    });
    const matchedOrders = [];
    let remainingQty = order.remainingQty;
    for (const opposite of oppositeOrders) {
        if (remainingQty <= 0)
            break;
        const matchQty = Math.min(remainingQty, opposite.remainingQty);
        const tradePrice = opposite.price; // Maker fiyatı kullanılır
        const totalDetails = tradePrice.mul(matchQty);
        // ⚠️ KRİTİK: Optimistic Concurrency Control
        const updated = await tx.marketOrder.updateMany({
            where: {
                id: opposite.id,
                filledQuantity: opposite.filledQuantity, // Versiyon kontrolü
                status: { in: [client_1.MarketOrderStatus.OPEN, client_1.MarketOrderStatus.PARTIAL] },
            },
            data: {
                filledQuantity: opposite.filledQuantity + matchQty,
                remainingQty: opposite.remainingQty - matchQty,
                status: opposite.remainingQty - matchQty === 0
                    ? client_1.MarketOrderStatus.FILLED
                    : client_1.MarketOrderStatus.PARTIAL,
                filledAt: opposite.remainingQty - matchQty === 0 ? new Date() : undefined,
            },
        });
        if (updated.count === 0)
            continue;
        // ---------------------------------------------------------
        // ⚔️ TRADE EXECUTION (Missing Logic Implemented)
        // ---------------------------------------------------------
        // 1. Create Trade Record
        const trade = await tx.marketTrade.create({
            data: {
                tradePairId: tradePair.id,
                buyerId: order.side === 'BUY' ? order.userId : opposite.userId,
                sellerId: order.side === 'SELL' ? order.userId : opposite.userId,
                buyOrderId: order.side === 'BUY' ? order.id : opposite.id,
                sellOrderId: order.side === 'SELL' ? order.id : opposite.id,
                price: tradePrice,
                quantity: matchQty,
                totalAmount: totalDetails,
            },
        });
        // 2. Transfer Assets
        const buyerId = trade.buyerId;
        const sellerId = trade.sellerId;
        // 2.1 Transfer Quote Asset (Buyer -> Seller)
        if (tradePair.quoteAsset === 'USD') {
            // Buyer's USD is already RESERVED.
            // We need to "Spend" the reservation and "Add" to Seller.
            // Decrease Buyer's Reserved Balance (Spent)
            // Note: In `market.order.service`, we called `reserveFunds` which moves Available -> Reserved.
            // So here we just decrement Reserved.
            await tx.wallet.update({
                where: { userId: buyerId },
                data: {
                    usdReserved: { decrement: totalDetails },
                },
            });
            // Increase Seller's Balance (Available)
            await tx.wallet.update({
                where: { userId: sellerId },
                data: {
                    usdBalance: { increment: totalDetails },
                },
            });
        }
        else if (tradePair.quoteAsset === 'ITEM' && tradePair.quoteItemId) {
            // Transfer Quote Item from Buyer -> Seller
            if (order.side === 'BUY') {
                // Buyer is current order. They have a reservation.
                await tx.marketItemReservation.updateMany({
                    where: { marketOrderId: order.id },
                    data: { consumedQuantity: { increment: totalDetails.toNumber() } },
                });
                // Buyer item is physically deducted from UserItem table?
                // Strategy:
                // - Reservation holds it.
                // - When consumed, we effectively "burn" it from the reservation perspective (it's used).
                // - AND we must deduct it from UserItem if reservation didn't already?
                // Check `reserveUserItem` logic: usually it doesn't deduct from UserItem, just marks reservation.
                // But `createMarketOrder` logic said:
                // "Reserved Item Id" is set.
                // If we look at `wallet.service` reserveFunds -> updates Wallet (Balance--, Reserved++).
                // For Items -> `marketItemReservation` created. UserItem quantity is NOT deducted yet?
                // Wait, `market.order.service.ts`:
                // `availableQty = userItem.quantity - reservedQty`.
                // So UserItem.quantity matches "Total Owned".
                // So YES, we must Decrement UserItem quantity now regarding the spent amount.
                if (order.reservedItemId) {
                    await tx.userItem.update({
                        where: { id: order.reservedItemId },
                        data: { quantity: { decrement: totalDetails.toNumber() } },
                    });
                }
            }
            else {
                // Buyer is Opposite Order.
                await tx.marketItemReservation.updateMany({
                    where: { marketOrderId: opposite.id },
                    data: { consumedQuantity: { increment: totalDetails.toNumber() } },
                });
                if (opposite.reservedItemId) {
                    await tx.userItem.update({
                        where: { id: opposite.reservedItemId },
                        data: { quantity: { decrement: totalDetails.toNumber() } },
                    });
                }
            }
            // Credit Seller (Add Item)
            // Check if seller has item entry, if not create
            // Using upsert for atomicity
            // Need to find level? Quote items are usually level 0.
            await tx.userItem.upsert({
                where: {
                    user_item_unique_user_item: { userId: sellerId, itemId: tradePair.quoteItemId, level: 0 },
                },
                update: { quantity: { increment: totalDetails.toNumber() } },
                create: {
                    userId: sellerId,
                    itemId: tradePair.quoteItemId,
                    quantity: totalDetails.toNumber(),
                    level: 0,
                },
            });
        }
        // 2.2 Transfer Base Asset (Seller -> Buyer)
        // Seller has reserved the Base Item.
        // Consume Seller Reservation
        const sellOrder = order.side === 'SELL' ? order : opposite;
        if (sellOrder.reservedItemId) {
            await tx.marketItemReservation.updateMany({
                where: { marketOrderId: sellOrder.id },
                data: { consumedQuantity: { increment: matchQty } },
            });
            // Deduct from Seller Inventory
            await tx.userItem.update({
                where: { id: sellOrder.reservedItemId },
                data: { quantity: { decrement: matchQty } },
            });
        }
        // Credit Buyer Inventory
        await tx.userItem.upsert({
            where: {
                user_item_unique_user_item: { userId: buyerId, itemId: tradePair.baseItemId, level: 0 },
            },
            update: { quantity: { increment: matchQty } },
            create: {
                userId: buyerId,
                itemId: tradePair.baseItemId,
                quantity: matchQty,
                level: 0,
            },
        });
        // 3. Update Trade Pair Stats
        await tx.tradePair.update({
            where: { id: tradePair.id },
            data: {
                lastPrice: tradePrice,
                // Volume logic is complex for incremental updates.
                // We usually depend on `update24hStats` cron for correct 24h volume.
                // But we can update "Total Volume" if it exists, or just leave it to cron.
                // Let's at least update lastPrice which is critical for UI.
            },
        });
        // ---------------------------------------------------------
        // END TRADE EXECUTION
        // ---------------------------------------------------------
        matchedOrders.push({
            oppositeOrderId: opposite.id,
            matchedQuantity: matchQty,
            price: tradePrice,
        });
        remainingQty -= matchQty;
    }
    const totalFilledQuantity = order.quantity - remainingQty;
    // Kendi emrimizi güncelle
    if (totalFilledQuantity > 0) {
        await tx.marketOrder.update({
            where: { id: order.id },
            data: {
                filledQuantity: totalFilledQuantity,
                remainingQty: remainingQty,
                status: remainingQty === 0 ? client_1.MarketOrderStatus.FILLED : client_1.MarketOrderStatus.PARTIAL,
                filledAt: remainingQty === 0 ? new Date() : undefined,
            },
        });
    }
    return {
        matchedOrders,
        totalFilledQuantity,
        hasMore: oppositeOrders.length === limit && remainingQty > 0, // Limit kadar veri geldiyse ve hala alacak varsa devamı olabilir
    };
}
/**
 * Quote hesaplar - DB'ye yazmadan maliyet tahmini
 * Order book'u tarar, sanal toplama yapar
 */
async function calculateQuote(tx, tradePairId, side, quantity) {
    const oppositeSide = side === 'BUY' ? 'SELL' : 'BUY';
    const oppositeOrders = await tx.marketOrder.findMany({
        where: {
            tradePairId,
            side: oppositeSide,
            status: { in: [client_1.MarketOrderStatus.OPEN, client_1.MarketOrderStatus.PARTIAL] },
            remainingQty: { gt: 0 },
        },
        orderBy: [{ price: side === 'BUY' ? 'asc' : 'desc' }, { createdAt: 'asc' }],
        select: {
            price: true,
            remainingQty: true,
        },
    });
    const fills = [];
    let remainingQty = quantity;
    let totalAmount = new client_1.Prisma.Decimal(0);
    let totalFilledQty = 0;
    for (const order of oppositeOrders) {
        if (remainingQty <= 0)
            break;
        if (!order.price)
            continue;
        const fillQty = Math.min(remainingQty, order.remainingQty);
        const fillTotal = order.price.mul(fillQty);
        fills.push({
            price: order.price,
            quantity: fillQty,
            total: fillTotal,
        });
        totalAmount = totalAmount.add(fillTotal);
        totalFilledQty += fillQty;
        remainingQty -= fillQty;
    }
    const estimatedPrice = totalFilledQty > 0 ? totalAmount.div(totalFilledQty) : new client_1.Prisma.Decimal(0);
    return {
        estimatedPrice,
        estimatedTotal: totalAmount,
        availableQuantity: totalFilledQty,
        fills,
    };
}
//# sourceMappingURL=matching.engine.js.map