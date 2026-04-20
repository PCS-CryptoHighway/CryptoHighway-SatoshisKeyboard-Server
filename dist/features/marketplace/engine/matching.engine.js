"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchOrder = matchOrder;
exports.calculateQuote = calculateQuote;
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const memoryCore_service_1 = require("../../memoryCore/memoryCore.service");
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
    const now = new Date();
    // Karşı emirleri bul (en iyi fiyattan başlayarak)
    const oppositeOrders = await tx.marketDeployment.findMany({
        where: {
            techNetworkId: order.techNetworkId,
            side: oppositeSide,
            status: { in: [client_1.MarketDeploymentStatus.OPEN, client_1.MarketDeploymentStatus.PARTIAL] },
            remainingQty: { gt: 0 },
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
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
    const filledOrderIds = [];
    let remainingQty = order.remainingQty;
    let spentForOrder = new client_1.Prisma.Decimal(0); // Accumulator for the main order's spent reservation
    for (const opposite of oppositeOrders) {
        if (remainingQty <= 0)
            break;
        const matchQty = Math.min(remainingQty, opposite.remainingQty);
        const tradePrice = opposite.price; // Maker fiyatı kullanılır
        const totalDetails = tradePrice.mul(matchQty);
        // Update 'spent' accumulator if WE are the buyer (paying USD/Item)
        if (order.side === 'BUY') {
            spentForOrder = spentForOrder.add(totalDetails);
        }
        // ⚠️ KRİTİK: Optimistic Concurrency Control
        // Prepare data for opposite order update
        const oppositeIsFilled = opposite.remainingQty - matchQty === 0;
        const oppositeUpdateData = {
            filledQuantity: opposite.filledQuantity + matchQty,
            remainingQty: opposite.remainingQty - matchQty,
            status: oppositeIsFilled ? client_1.MarketDeploymentStatus.FILLED : client_1.MarketDeploymentStatus.PARTIAL,
            filledAt: oppositeIsFilled ? new Date() : undefined,
        };
        // If Opposite is BUYER (and paying USD/Item), decrement their reservation logic
        if (order.side === 'SELL') {
            // We are selling, Opposite is Buying.
            // If Opposite has reservation (USD or Quote Item), we must decrement it.
            // Note: For Limit Orders, this leaves "change" if price is better.
            // We handle simple decrement here. Cleanup of 'change' for opposite orders
            // needs a dedicated cleanup job or specific check.
            // For now, we ensure we don't 'leak' reservation in the Order record vs MemoryCore.
            if (opposite.reservedAmount && opposite.reservedAmount.gt(0)) {
                oppositeUpdateData.reservedAmount = { decrement: totalDetails };
            }
        }
        const updated = await tx.marketDeployment.updateMany({
            where: {
                id: opposite.id,
                filledQuantity: opposite.filledQuantity, // Versiyon kontrolü
                status: { in: [client_1.MarketDeploymentStatus.OPEN, client_1.MarketDeploymentStatus.PARTIAL] },
            },
            data: oppositeUpdateData,
        });
        if (updated.count === 0)
            continue;
        if (oppositeIsFilled)
            filledOrderIds.push(opposite.id);
        // ---------------------------------------------------------
        // ⚔️ TRADE EXECUTION (Missing Logic Implemented)
        // ---------------------------------------------------------
        // 1. Create Trade Record
        const trade = await tx.marketExchange.create({
            data: {
                techNetworkId: tradePair.id,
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
        if (tradePair.quoteAsset === 'P1X') {
            // Buyer's USD is already RESERVED.
            // We need to "Spend" the reservation and "Add" to Seller.
            // Decrease Buyer's Reserved Balance (Spent)
            await (0, memoryCore_service_1.withDrawFunds)(tx, {
                userId: buyerId,
                amount: totalDetails,
                source: 'RESERVED',
                pool: 'TERMINAL',
            }, {
                type: client_1.MemoryCoreTransactionType.TRADE_BUY,
                referenceId: trade.id,
                referenceType: 'MARKET_TRADE',
                description: `Market Buy Pair:${tradePair.id}`,
            });
            // Increase Seller's Balance (Available)
            await (0, memoryCore_service_1.depositFunds)(tx, {
                userId: sellerId,
                amount: totalDetails,
                pool: 'TERMINAL',
            }, {
                type: client_1.MemoryCoreTransactionType.TRADE_SELL,
                referenceId: trade.id,
                referenceType: 'MARKET_TRADE',
                description: `Market Sell Pair:${tradePair.id}`,
            });
        }
        else if (tradePair.quoteAsset === 'ITEM' && tradePair.quoteItemId) {
            // Transfer Quote Item from Buyer -> Seller
            const quoteQty = Math.ceil(totalDetails.toNumber());
            if (order.side === 'BUY') {
                // Buyer is current order. They have a reservation.
                if (order.reservedItemId) {
                    await tx.marketItemReservation.updateMany({
                        where: { marketOrderId: order.id },
                        data: { consumedQuantity: { increment: quoteQty } },
                    });
                    await tx.userItem.update({
                        where: { id: order.reservedItemId },
                        data: { quantity: { decrement: quoteQty } },
                    });
                }
            }
            else {
                // Buyer is Opposite Order.
                if (opposite.reservedItemId) {
                    await tx.marketItemReservation.updateMany({
                        where: { marketOrderId: opposite.id },
                        data: { consumedQuantity: { increment: quoteQty } },
                    });
                    await tx.userItem.update({
                        where: { id: opposite.reservedItemId },
                        data: { quantity: { decrement: quoteQty } },
                    });
                }
            }
            // Credit Seller (Add Item)
            // Check if seller has item entry, if not create
            // Using upsert for atomicity
            await tx.userItem.upsert({
                where: {
                    user_item_unique_user_item: { userId: sellerId, itemId: tradePair.quoteItemId, level: 0 },
                },
                update: { quantity: { increment: quoteQty } },
                create: {
                    userId: sellerId,
                    itemId: tradePair.quoteItemId,
                    quantity: quoteQty,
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
        await tx.techNetwork.update({
            where: { id: tradePair.id },
            data: {
                lastPrice: tradePrice,
            },
        });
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
        const isFilled = remainingQty === 0;
        const updateData = {
            filledQuantity: totalFilledQuantity,
            remainingQty: remainingQty,
            status: isFilled ? client_1.MarketDeploymentStatus.FILLED : client_1.MarketDeploymentStatus.PARTIAL,
            filledAt: isFilled ? new Date() : undefined,
        };
        // Handle Reservation Update for the Main Order
        if (order.reservedAmount && order.reservedAmount.gt(0)) {
            // Decrement by what we actually spent
            updateData.reservedAmount = { decrement: spentForOrder };
            // If Filled, Release "Change" (Leftover Reservation)
            if (isFilled && order.side === 'BUY') {
                const leftover = order.reservedAmount.minus(spentForOrder);
                if (leftover.gt(0)) {
                    // Release the leftover funds from MemoryCore
                    if (tradePair.quoteAsset === 'P1X') {
                        await (0, memoryCore_service_1.releaseFunds)(tx, {
                            userId: order.userId,
                            amount: leftover,
                            pool: 'TERMINAL',
                        }, {
                            type: client_1.MemoryCoreTransactionType.RELEASE,
                            referenceId: order.id,
                            referenceType: 'MARKET_ORDER',
                            description: 'Unused reservation return',
                        });
                    }
                    else if (tradePair.quoteAsset === 'ITEM' && order.reservedItemId) {
                        // Release leftover Item Reservation
                        await tx.userItem.update({
                            where: { id: order.reservedItemId },
                            data: { quantity: { increment: leftover.toNumber() } },
                        });
                        // Update Reservation Record to reflect reduced quantity?
                        // Optional but good for consistency.
                        await tx.marketItemReservation.updateMany({
                            where: { marketOrderId: order.id },
                            data: { quantity: { decrement: leftover.toNumber() } },
                        });
                    }
                    // And set Order Reservation to 0 (since we released all rest)
                    updateData.reservedAmount = new client_1.Prisma.Decimal(0);
                }
            }
        }
        await tx.marketDeployment.update({
            where: { id: order.id },
            data: updateData,
        });
        if (isFilled)
            filledOrderIds.push(order.id);
    }
    return {
        matchedOrders,
        totalFilledQuantity,
        filledOrderIds,
        hasMore: oppositeOrders.length === limit && remainingQty > 0, // Limit kadar veri geldiyse ve hala alacak varsa devamı olabilir
    };
}
/**
 * Quote hesaplar - DB'ye yazmadan maliyet tahmini
 * Order book'u tarar, sanal toplama yapar
 */
async function calculateQuote(tx, techNetworkId, side, quantity) {
    const oppositeSide = side === 'BUY' ? 'SELL' : 'BUY';
    const now = new Date();
    const oppositeOrders = await tx.marketDeployment.findMany({
        where: {
            techNetworkId,
            side: oppositeSide,
            status: { in: [client_1.MarketDeploymentStatus.OPEN, client_1.MarketDeploymentStatus.PARTIAL] },
            remainingQty: { gt: 0 },
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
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