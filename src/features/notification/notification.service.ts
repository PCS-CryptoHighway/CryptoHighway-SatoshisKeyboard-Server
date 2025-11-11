import { DeliveryStatus, NotificationTopic } from '@prisma/client';
import { checkUserNotificationPreference } from './preference/preference.service';
import { getActiveDeviceTokensByUserId } from './device/device.service';
import { getNotificationTemplateByKey, getRenderedTemplateMap } from './template/template.service';
import logger from '../../core/config/logger';
import { createManyDeliveries } from './delivery/delivery.service';

export type SendNotificationPayload = {
  userId: string;
  topic: NotificationTopic;
  templateKey: string;
  data?: Record<string, string>;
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
    if (devices.length === 0) {
      logger.debug(`[Notification] User ${userId} has no active devices. Skipping.`);
      return;
    }
    const template = await getNotificationTemplateByKey(templateKey);
    if (!template) {
      logger.error(`[Notification] Template not found: ${templateKey}`);
      return;
    }
    const uniqueLocales = [...new Set(devices.map(d => d.locale))];
    const contentMap = await getRenderedTemplateMap(template.id, uniqueLocales);
    const deliveriesToCreate = devices.map(device => {
      const content = contentMap.get(device.locale)!;

      const titleRaw = payload.titleOverride ?? content.title;
      const bodyRaw = payload.bodyOverride ?? content.body;
      return {
        userId,
        deviceTokenId: device.id,
        topic,
        locale: device.locale,
        timezone: device.timezone,
        title: renderString(titleRaw, data),
        body: renderString(bodyRaw, data),
        dataJson: { ...(content.dataJson as object), ...data },
        deepLink: payload.deepLinkOverride ?? content.deepLink,
        imageUrl: payload.imageUrlOverride ?? content.imageUrl,
        sound: content.sound,
        status: DeliveryStatus.QUEUED,
      };
    });
    if (deliveriesToCreate.length > 0) {
      await createManyDeliveries(deliveriesToCreate);
      logger.info(
        `[Notification] Queued ${deliveriesToCreate.length} notifications for user ${userId}`,
      );
    }
  } catch (error) {
    logger.error('[Notification] Failed to send event notification', { error, payload });
  }
};

const renderString = (template: string, data: Record<string, string>): string => {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => data[key] || '');
};
