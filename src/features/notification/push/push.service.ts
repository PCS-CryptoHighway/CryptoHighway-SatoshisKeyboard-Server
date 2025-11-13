import { DeliveryStatus, NotificationDelivery } from '@prisma/client';
import logger from '../../../core/config/logger';
import {
  FcmMessage,
  FcmResponse,
  sendPushNotificationBatch,
} from '../../../core/firebase/push.service';
import prisma from '../../../core/config/db';
import { DeliveryWithToken } from './push.type';

const BATCH_SIZE = 100;

export const processPushBatch = async (): Promise<number> => {
  let deliveries: DeliveryWithToken[] = [];
  try {
    deliveries = await claimDeliveries();

    if (deliveries.length === 0) {
      return 0;
    }

    const pushableDeliveries = deliveries.filter(d => d.token && d.token.length > 0);
    const inAppOnlyDeliveries = deliveries.filter(d => !d.token || d.token.length === 0);

    logger.info(`[PushService] Claimed ${deliveries.length} deliveries. Preparing to send...`);

    let fcmResults: FcmResponse[] = [];
    if (pushableDeliveries.length > 0) {
      const messages: FcmMessage[] = pushableDeliveries.map(d => ({
        token: d.token,
        title: d.title,
        body: d.body,
        data: (d.dataJson as { [key: string]: string }) ?? undefined,
      }));
      fcmResults = await sendPushNotificationBatch(messages);
      await updateDeliveryResults(pushableDeliveries, fcmResults);
    }
    await markInAppDeliveriesAsSent(inAppOnlyDeliveries);
    logger.info(`[PushService] Successfully processed ${deliveries.length} deliveries.`);
    return deliveries.length;
  } catch (error) {
    logger.error('[PushService] Critical error during batch processing', { error });
    if (deliveries.length > 0) {
      await requeueFailedBatch(deliveries.map(d => d.id));
    }
    return 0;
  }
};

/**
 * Atomik olarak 'QUEUED' olan X kaydı bulur, 'SENDING'e çeker ve
 * cihaz token'larıyla birlikte döndürür.
 */
const claimDeliveries = async (): Promise<DeliveryWithToken[]> => {
  return prisma.$transaction(async tx => {
    const candidates = await tx.notificationDelivery.findMany({
      where: { status: DeliveryStatus.QUEUED },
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
        status: DeliveryStatus.QUEUED,
      },
      data: { status: DeliveryStatus.SENDING },
    });

    const deliveries = await tx.notificationDelivery.findMany({
      where: {
        id: { in: ids },
        status: DeliveryStatus.SENDING,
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
const updateDeliveryResults = async (
  deliveries: DeliveryWithToken[],
  fcmResults: FcmResponse[],
) => {
  const promises: any[] = [];
  for (let i = 0; i < deliveries.length; i++) {
    const delivery = deliveries[i];
    const result = fcmResults[i];

    if (result.success) {
      promises.push(
        prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: DeliveryStatus.SENT,
            sentAt: new Date(),
            providerMsgId: result.messageId,
          },
        }),
      );
    } else {
      promises.push(
        prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: DeliveryStatus.FAILED,
          },
        }),
      );
    }
  }
  await Promise.all(promises);
};

/**
 * İşleme sırasında kritik bir hata olursa, 'SENDING'de takılı kalan
 * kayıtları 'QUEUED'a geri döndürür ki bir sonraki döngüde tekrar denensin.
 */
const requeueFailedBatch = async (ids: string[]) => {
  logger.warn(`[PushService] Re-queuing ${ids.length} deliveries due to processing failure.`);
  await prisma.notificationDelivery.updateMany({
    where: {
      id: { in: ids },
      status: DeliveryStatus.SENDING,
    },
    data: { status: DeliveryStatus.QUEUED },
  });
};

const markInAppDeliveriesAsSent = async (deliveries: DeliveryWithToken[]) => {
  if (deliveries.length === 0) return;
  const ids = deliveries.map(d => d.id);
  await prisma.notificationDelivery.updateMany({
    where: { id: { in: ids } },
    data: {
      status: DeliveryStatus.SENT,
      sentAt: new Date(),
      providerMsgId: 'IN_APP_ONLY',
    },
  });
};
