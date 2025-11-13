"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendNotification = void 0;
const client_1 = require("@prisma/client");
const preference_service_1 = require("./preference/preference.service");
const device_service_1 = require("./device/device.service");
const template_service_1 = require("./template/template.service");
const logger_1 = __importDefault(require("../../core/config/logger"));
const delivery_service_1 = require("./delivery/delivery.service");
const sendNotification = async (payload) => {
    const { userId, topic, templateKey, data = {} } = payload;
    try {
        const isAllowed = await (0, preference_service_1.checkUserNotificationPreference)(userId, topic);
        if (!isAllowed) {
            logger_1.default.debug(`[Notification] User ${userId} has disabled topic ${topic}. Skipping.`);
            return;
        }
        const devices = await (0, device_service_1.getActiveDeviceTokensByUserId)(userId);
        const template = await (0, template_service_1.getNotificationTemplateByKey)(templateKey);
        if (!template) {
            logger_1.default.error(`[Notification] Template not found: ${templateKey}`);
            return;
        }
        let deliveriesToCreate = [];
        if (devices.length > 0) {
            const uniqueLocales = [...new Set(devices.map(d => d.locale))];
            const contentMap = await (0, template_service_1.getRenderedTemplateMap)(template.id, uniqueLocales);
            deliveriesToCreate = devices.map(device => {
                const content = contentMap.get(device.locale);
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
                    dataJson: { ...content.dataJson, ...data },
                    deepLink: payload.deepLinkOverride ?? content.deepLink,
                    imageUrl: payload.imageUrlOverride ?? content.imageUrl,
                    sound: content.sound,
                    status: client_1.DeliveryStatus.QUEUED,
                };
            });
        }
        else {
            const defaultLocale = 'tr-TR';
            const contentMap = await (0, template_service_1.getRenderedTemplateMap)(template.id, [defaultLocale]);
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
                    title: renderString(titleRaw, data),
                    body: renderString(bodyRaw, data),
                    dataJson: { ...content.dataJson, ...data },
                    deepLink: payload.deepLinkOverride ?? content.deepLink,
                    imageUrl: payload.imageUrlOverride ?? content.imageUrl,
                    sound: content.sound,
                    status: client_1.DeliveryStatus.QUEUED,
                });
            }
        }
        if (deliveriesToCreate.length > 0) {
            await (0, delivery_service_1.createManyDeliveries)(deliveriesToCreate);
        }
    }
    catch (error) {
        logger_1.default.error('[Notification] Failed to send event notification', { error, payload });
    }
};
exports.sendNotification = sendNotification;
const renderString = (template, data) => {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) => data[key] || '');
};
//# sourceMappingURL=notification.service.js.map