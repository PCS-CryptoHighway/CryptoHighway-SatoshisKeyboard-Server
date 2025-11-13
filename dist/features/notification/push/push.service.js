"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processPushBatch = void 0;
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const push_service_1 = require("../../../core/firebase/push.service");
const db_1 = __importDefault(require("../../../core/config/db"));
const BATCH_SIZE = 100;
const processPushBatch = async () => {
    let deliveries = [];
    try {
        deliveries = await claimDeliveries();
        if (deliveries.length === 0) {
            return 0;
        }
        const pushableDeliveries = deliveries.filter(d => d.token && d.token.length > 0);
        const inAppOnlyDeliveries = deliveries.filter(d => !d.token || d.token.length === 0);
        logger_1.default.info(`[PushService] Claimed ${deliveries.length} deliveries. Preparing to send...`);
        let fcmResults = [];
        if (pushableDeliveries.length > 0) {
            const messages = pushableDeliveries.map(d => ({
                token: d.token,
                title: d.title,
                body: d.body,
                data: d.dataJson ?? undefined,
            }));
            fcmResults = await (0, push_service_1.sendPushNotificationBatch)(messages);
            await updateDeliveryResults(pushableDeliveries, fcmResults);
        }
        await markInAppDeliveriesAsSent(inAppOnlyDeliveries);
        logger_1.default.info(`[PushService] Successfully processed ${deliveries.length} deliveries.`);
        return deliveries.length;
    }
    catch (error) {
        logger_1.default.error('[PushService] Critical error during batch processing', { error });
        if (deliveries.length > 0) {
            await requeueFailedBatch(deliveries.map(d => d.id));
        }
        return 0;
    }
};
exports.processPushBatch = processPushBatch;
/**
 * Atomik olarak 'QUEUED' olan X kaydı bulur, 'SENDING'e çeker ve
 * cihaz token'larıyla birlikte döndürür.
 */
const claimDeliveries = async () => {
    return db_1.default.$transaction(async (tx) => {
        const candidates = await tx.notificationDelivery.findMany({
            where: { status: client_1.DeliveryStatus.QUEUED },
            take: BATCH_SIZE,
            orderBy: { queuedAt: 'asc' },
            select: { id: true, deviceToken: { select: { token: true } } },
        });
        if (candidates.length === 0) {
            return [];
        }
        const ids = candidates.map(c => c.id);
        await tx.notificationDelivery.updateMany({
            where: {
                id: { in: ids },
                status: client_1.DeliveryStatus.QUEUED,
            },
            data: { status: client_1.DeliveryStatus.SENDING },
        });
        const deliveries = await tx.notificationDelivery.findMany({
            where: {
                id: { in: ids },
                status: client_1.DeliveryStatus.SENDING,
            },
            orderBy: { queuedAt: 'asc' },
            include: {
                deviceToken: { select: { token: true } },
            },
        });
        return deliveries.map(d => ({
            token: d.deviceToken?.token ?? '',
            ...d,
        }));
    });
};
/**
 * FCM'den gelen cevapları veritabanına yazar.
 */
const updateDeliveryResults = async (deliveries, fcmResults) => {
    const promises = [];
    for (let i = 0; i < deliveries.length; i++) {
        const delivery = deliveries[i];
        const result = fcmResults[i];
        if (result.success) {
            promises.push(db_1.default.notificationDelivery.update({
                where: { id: delivery.id },
                data: {
                    status: client_1.DeliveryStatus.SENT,
                    sentAt: new Date(),
                    providerMsgId: result.messageId,
                },
            }));
        }
        else {
            promises.push(db_1.default.notificationDelivery.update({
                where: { id: delivery.id },
                data: {
                    status: client_1.DeliveryStatus.FAILED,
                },
            }));
        }
    }
    await Promise.all(promises);
};
/**
 * İşleme sırasında kritik bir hata olursa, 'SENDING'de takılı kalan
 * kayıtları 'QUEUED'a geri döndürür ki bir sonraki döngüde tekrar denensin.
 */
const requeueFailedBatch = async (ids) => {
    logger_1.default.warn(`[PushService] Re-queuing ${ids.length} deliveries due to processing failure.`);
    await db_1.default.notificationDelivery.updateMany({
        where: {
            id: { in: ids },
            status: client_1.DeliveryStatus.SENDING,
        },
        data: { status: client_1.DeliveryStatus.QUEUED },
    });
};
const markInAppDeliveriesAsSent = async (deliveries) => {
    if (deliveries.length === 0)
        return;
    const ids = deliveries.map(d => d.id);
    await db_1.default.notificationDelivery.updateMany({
        where: { id: { in: ids } },
        data: {
            status: client_1.DeliveryStatus.SENT,
            sentAt: new Date(),
            providerMsgId: 'IN_APP_ONLY',
        },
    });
};
//# sourceMappingURL=push.service.js.map