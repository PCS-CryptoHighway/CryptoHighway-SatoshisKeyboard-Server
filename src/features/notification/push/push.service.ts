import { DeliveryStatus } from '@prisma/client';
import logger, { maskSecret } from '../../../core/config/logger';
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
        // HÜKÜM SÜPÜRMESİ (2026-08-09): deepLink FCM data'ya HİÇ konmuyordu —
        // şablonların vaat ettiği varış (terminal/pro/store) cihaza ulaşmıyor,
        // her push tap'i app köküne düşüyordu. iOS tarafı PushDeepLinkRouter
        // ile userInfo["deepLink"]'i işler.
        data: {
          ...((d.dataJson as { [key: string]: string }) ?? {}),
          ...(d.deepLink ? { deepLink: d.deepLink } : {}),
        },
      }));

      fcmResults = await sendPushNotificationBatch(messages);

      // 👇 GÜNCELLENEN KISIM BURASI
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
 * Atomik olarak 'QUEUED' olan X kaydı bulur, 'SENDING'e çeker.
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
 * Push gitmese bile SENT olarak işaretler, hatalı tokenları siler.
 */
const updateDeliveryResults = async (
  deliveries: DeliveryWithToken[],
  fcmResults: FcmResponse[],
) => {
  const promises: any[] = [];

  // Toplu silinecek tokenları burada biriktirebiliriz ama
  // transaction bütünlüğü için promise array içine gömmek daha güvenli.

  for (let i = 0; i < deliveries.length; i++) {
    const delivery = deliveries[i];
    const result = fcmResults[i];

    if (result.success) {
      // ✅ BAŞARILI DURUM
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
      // ❌ HATA DURUMU (Ama yine de SENT yapıyoruz)

      const errorCode = result.error?.code || 'unknown';

      // Hata koduna göre token ölü mü kontrol et
      const isDeadToken =
        errorCode === 'messaging/registration-token-not-registered' ||
        errorCode === 'messaging/invalid-registration-token' ||
        errorCode === 'messaging/invalid-argument';

      // 1. Bildirimi SENT yap — push başarısız olsa da in-app inbox teslimatı geçerli
      //    (NotificationDelivery çift amaçlı: push + uygulama içi bildirim). Bu kasıtlı.
      //    FIX (audit MEDIUM): hata bilgisi providerMsgId hack'i ('PUSH_FAIL:..') yerine
      //    dedicated errorCode/errorMessage kolonlarına yazılıyor.
      promises.push(
        prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: DeliveryStatus.SENT,
            sentAt: new Date(),
            errorCode,
            errorMessage: result.error?.message ?? null,
          },
        }),
      );

      // 2. Eğer token ölüyse, veritabanından sil (Temizlik)
      if (isDeadToken && delivery.token) {
        // GÜVENLİK (2026-08-22): burada ham FCM cihaz token'ı MESAJ STRING'İNE
        // interpole ediliyordu (`Removing dead token: ${delivery.token}`) ve
        // application-*.log dosyalarına düz metin düşüyordu. Transport'a eklenen
        // anahtar-tabanlı redaksiyon bu sınıfı GÖREMEZ — sır anahtarın değeri
        // değil, mesajın kendisiydi. Çözüm interpolasyonu SÖKMEK: token META'ya,
        // sha256-ilk-8 parmak iziyle geçer (device.service.ts `mask()` emsali).
        // `tokenHash` adı bilerek seçildi: redaksiyonun sonek muafiyetine (`hash$`)
        // takılır, yani parmak izi kendi korumamız tarafından silinmez.
        logger.warn('[PushService] Removing dead token', {
          tokenHash: maskSecret(delivery.token),
          deliveryId: delivery.id,
          errorCode,
        });
        promises.push(
          prisma.deviceToken.deleteMany({
            where: { token: delivery.token },
          }),
        );
      }
    }
  }

  // Tüm işlemleri paralel olarak çalıştır
  await Promise.all(promises);
};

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
