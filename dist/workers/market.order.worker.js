"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarketOrderWorker = void 0;
const bullmq_1 = require("bullmq");
const redis_1 = require("../core/config/redis");
const logger_1 = __importDefault(require("../core/config/logger"));
const db_1 = __importDefault(require("../core/config/db"));
const client_1 = require("@prisma/client");
const market_order_queue_1 = require("../features/marketplace/order/market.order.queue");
const matching_engine_1 = require("../features/marketplace/engine/matching.engine");
const notification_queue_1 = require("../features/notification/notification.queue");
class MarketOrderWorker {
    worker;
    constructor() {
        this.worker = new bullmq_1.Worker(market_order_queue_1.MARKET_ORDER_QUEUE_NAME, async (job) => {
            await this.processJob(job);
        }, {
            connection: redis_1.redisOptions,
            concurrency: 5, // Process 5 orders concurrently
            limiter: {
                max: 100,
                duration: 1000,
            },
        });
        this.worker.on('completed', job => {
            logger_1.default.info(`[MarketOrderWorker] Job ${job.id} completed`, { orderId: job.data.orderId });
        });
        this.worker.on('failed', (job, err) => {
            logger_1.default.error(`[MarketOrderWorker] Job ${job?.id} failed`, {
                orderId: job?.data.orderId,
                err: err.message,
            });
        });
    }
    async start() {
        logger_1.default.info('[MarketOrderWorker] Started');
    }
    async processJob(job) {
        const { orderId, tradePairId } = job.data;
        const BATCH_SIZE = 50;
        let hasMore = true;
        let loopCount = 0;
        logger_1.default.info('[MarketOrderWorker] Processing order', { orderId });
        try {
            while (hasMore) {
                // Sonsuz döngü koruması (örn: 100.000 işlem / 50 = 2000 döngü)
                if (loopCount > 5000) {
                    logger_1.default.warn('[MarketOrderWorker] Max loop count reached, pausing job', { orderId });
                    // Job'ı daha sonra tekrar denemek üzere bitir veya yeni bir job oluştur
                    // Şimdilik sadece logluyoruz, production'da 'delayed' job atılabilir.
                    break;
                }
                const result = await db_1.default.$transaction(async (tx) => {
                    const order = await tx.marketOrder.findUnique({ where: { id: orderId } });
                    if (!order || order.status === 'FILLED' || order.status === 'CANCELLED') {
                        return { hasMore: false, filledOrderIds: [] }; // Order bitti veya yok
                    }
                    if (order.expiresAt && order.expiresAt <= new Date()) {
                        logger_1.default.info('[MarketOrderWorker] Order is expired, skipping match', { orderId });
                        return { hasMore: false, filledOrderIds: [] };
                    }
                    const tradePair = await tx.tradePair.findUnique({ where: { id: tradePairId } });
                    if (!tradePair) {
                        logger_1.default.warn('[MarketOrderWorker] Trade pair not found', { tradePairId });
                        return { hasMore: false, filledOrderIds: [] };
                    }
                    // Run matching engine for ONE batch
                    // hasMore: true dönerse, hala eşleşecek emir var demektir.
                    // Bir sonraki turda yeni transaction ile devam ederiz.
                    return await (0, matching_engine_1.matchOrder)(tx, order, tradePair, BATCH_SIZE);
                }, {
                    timeout: 10000, // Her batch için 10sn süre yeterli
                    maxWait: 5000,
                });
                hasMore = result.hasMore;
                if (result.filledOrderIds.length) {
                    await this.notifyFilledOrders(result.filledOrderIds);
                }
                loopCount++;
                // Kısa bir mola (CPU/DB nefes alsın)
                if (hasMore) {
                    await new Promise(r => setTimeout(r, 50));
                }
            }
            logger_1.default.info('[MarketOrderWorker] Order processing complete', { orderId, loopCount });
        }
        catch (error) {
            logger_1.default.error('[MarketOrderWorker] Error processing order', { orderId, error });
            throw error;
        }
    }
    async close() {
        await this.worker.close();
    }
    async notifyFilledOrders(orderIds) {
        const uniqueOrderIds = Array.from(new Set(orderIds));
        if (!uniqueOrderIds.length)
            return;
        const orders = await db_1.default.marketOrder.findMany({
            where: {
                id: { in: uniqueOrderIds },
                status: 'FILLED',
            },
            select: {
                id: true,
                userId: true,
                side: true,
                quantity: true,
                filledQuantity: true,
                tradePairId: true,
            },
        });
        for (const order of orders) {
            try {
                await (0, notification_queue_1.sendNotificationEvent)({
                    userId: order.userId,
                    topic: client_1.NotificationTopic.MARKETPLACE,
                    templateKey: 'marketplace_order_filled',
                    data: {
                        orderId: order.id,
                        tradePairId: order.tradePairId,
                        side: order.side,
                        quantity: String(order.quantity),
                        filledQuantity: String(order.filledQuantity),
                    },
                });
            }
            catch (error) {
                logger_1.default.error('[MarketOrderWorker] failed to enqueue filled notification', {
                    orderId: order.id,
                    error,
                });
            }
        }
    }
}
exports.MarketOrderWorker = MarketOrderWorker;
//# sourceMappingURL=market.order.worker.js.map