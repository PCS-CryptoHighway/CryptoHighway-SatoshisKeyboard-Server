import { DeliveryStatus, NotificationTopic } from '@prisma/client';
import { checkUserNotificationPreference } from './preference/preference.service';
import { getActiveDeviceTokensByUserId } from './device/device.service';
import { getNotificationTemplateByKey, getRenderedTemplateMap } from './template/template.service';
import logger from '../../core/config/logger';
import { createManyDeliveries } from './delivery/delivery.service';
import { renderString, veriyiDuzlestir, type SablonVerisi } from './render-string';

export type SendNotificationPayload = {
  userId: string;
  topic: NotificationTopic;
  templateKey: string;
  /** Dize ya da yerel haritası (`{ 'tr-TR': …, 'en-US': … }`) — bkz. `render-string.ts`. */
  data?: SablonVerisi;
  titleOverride?: string;
  bodyOverride?: string;
  deepLinkOverride?: string;
  imageUrlOverride?: string;
};
export const sendNotification = async (payload: SendNotificationPayload) => {
  const { userId, topic, templateKey, data = {} } = payload;
  try {
    const isAllowed = await checkUserNotificationPreference(userId, topic);
    if (!isAllowed) {
      logger.debug(`[Notification] User ${userId} has disabled topic ${topic}. Skipping.`);
      return;
    }
    const devices = await getActiveDeviceTokensByUserId(userId);
    const template = await getNotificationTemplateByKey(templateKey);
    if (!template) {
      logger.error(`[Notification] Template not found: ${templateKey}`);
      return;
    }
    let deliveriesToCreate: any[] = [];

    if (devices.length > 0) {
      const uniqueLocales = [...new Set(devices.map(d => d.locale))];
      const contentMap = await getRenderedTemplateMap(template.id, uniqueLocales);

      deliveriesToCreate = devices.map(device => {
        const content = contentMap.get(device.locale)!;
        const titleRaw = payload.titleOverride ?? content.title;
        const bodyRaw = payload.bodyOverride ?? content.body;

        return {
          userId,
          deviceTokenId: device.id,
          topic,
          locale: device.locale,
          timezone: device.timezone,
          // F25.13: değişkenler CİHAZIN diline göre çözülür (`{{period}}` yerel haritası).
          title: renderString(titleRaw, data, device.locale),
          body: renderString(bodyRaw, data, device.locale),
          dataJson: { ...(content.dataJson as object), ...veriyiDuzlestir(data, device.locale) },
          deepLink: payload.deepLinkOverride ?? content.deepLink,
          imageUrl: payload.imageUrlOverride ?? content.imageUrl,
          sound: content.sound,
          status: DeliveryStatus.QUEUED,
        };
      });
    } else {
      const defaultLocale = 'tr-TR';
      const contentMap = await getRenderedTemplateMap(template.id, [defaultLocale]);
      const content = contentMap.get(defaultLocale);

      if (content) {
        const titleRaw = payload.titleOverride ?? content.title;
        const bodyRaw = payload.bodyOverride ?? content.body;

        deliveriesToCreate.push({
          userId,
          deviceTokenId: null,
          topic,
          locale: defaultLocale,
          timezone: 'Europe/Istanbul',
          title: renderString(titleRaw, data, defaultLocale),
          body: renderString(bodyRaw, data, defaultLocale),
          dataJson: { ...(content.dataJson as object), ...veriyiDuzlestir(data, defaultLocale) },
          deepLink: payload.deepLinkOverride ?? content.deepLink,
          imageUrl: payload.imageUrlOverride ?? content.imageUrl,
          sound: content.sound,
          status: DeliveryStatus.QUEUED,
        });
      }
    }

    if (deliveriesToCreate.length > 0) {
      await createManyDeliveries(deliveriesToCreate);
    }
  } catch (error) {
    logger.error('[Notification] Failed to send event notification', { error, payload });
  }
};

// `renderString` artık `./render-string.ts`te — saf, yerel-duyarlı, testli (F25.13).
