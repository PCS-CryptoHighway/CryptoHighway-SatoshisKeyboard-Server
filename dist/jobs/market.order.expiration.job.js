"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processExpiredMarketOrders = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const notification_queue_1 = require("../features/notification/notification.queue");
const market_order_service_1 = require("../features/marketplace/order/market.order.service");
const EXPIRED_ORDER_BATCH_SIZE = 100;
const buildPairLabel = (order) => {
    const quoteName = order.tradePair.quoteAsset === 'USD' ? 'USD' : order.tradePair.quoteItem?.name ?? 'ITEM';
    return `${order.tradePair.baseItem.name}/${quoteName}`;
};
const processExpiredMarketOrders = async () => {
    const now = new Date();
    let scanned = 0;
    let cancelled = 0;
    let notified = 0;
    logger_1.default.info('marketOrder.expire.job.start', { now: now.toISOString() });
    while (true) {
        const expiredOrders = await db_1.default.marketOrder.findMany({
            where: {
                type: 'LIMIT',
                status: { in: [client_1.MarketOrderStatus.OPEN, client_1.MarketOrderStatus.PARTIAL] },
                expiresAt: { lte: now },
            },
            include: {
                tradePair: {
                    include: {
                        baseItem: true,
                        quoteItem: true,
                    },
                },
            },
            orderBy: [{ expiresAt: 'asc' }, { createdAt: 'asc' }],
            take: EXPIRED_ORDER_BATCH_SIZE,
        });
        if (expiredOrders.length === 0) {
            break;
        }
        scanned += expiredOrders.length;
        for (const order of expiredOrders) {
            try {
                const didCancel = await (0, market_order_service_1.cancelMarketOrderBySystem)(order.id, now);
                if (!didCancel)
                    continue;
                cancelled += 1;
                await (0, notification_queue_1.sendNotificationEvent)({
                    userId: order.userId,
                    topic: client_1.NotificationTopic.MARKETPLACE,
                    templateKey: 'marketplace_order_expired',
                    data: {
                        orderId: order.id,
                        pair: buildPairLabel(order),
                        side: order.side,
                        quantity: String(order.quantity),
                        price: order.price?.toString() ?? '-',
                        expiresAt: order.expiresAt?.toISOString() ?? '',
                    },
                });
                notified += 1;
            }
            catch (error) {
                logger_1.default.error('marketOrder.expire.job.order.error', {
                    orderId: order.id,
                    error,
                });
            }
        }
        if (expiredOrders.length < EXPIRED_ORDER_BATCH_SIZE) {
            break;
        }
    }
    logger_1.default.info('marketOrder.expire.job.finish', {
        scanned,
        cancelled,
        notified,
    });
    return { scanned, cancelled, notified };
};
exports.processExpiredMarketOrders = processExpiredMarketOrders;
//# sourceMappingURL=market.order.expiration.job.js.map