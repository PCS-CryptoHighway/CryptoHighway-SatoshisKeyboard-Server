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