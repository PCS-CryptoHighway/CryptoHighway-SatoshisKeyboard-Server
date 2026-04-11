"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUnreadNotificationCount = exports.deleteAllNotifications = exports.markAllNotificationsAsRead = exports.markNotificationAsRead = exports.getNotificationsDeliveryList = exports.createManyDeliveries = exports.createNotificationDelivery = void 0;
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const db_1 = __importDefault(require("../../../core/config/db"));
const delivery_schema_1 = require("./delivery.schema");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const filter_parser_1 = require("../../../utils/filter-parser");
const deployment_by_1 = require("../../../utils/deployment-by");
const delivery_config_1 = require("./delivery.config");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const permission_service_1 = require("../../../core/services/permission.service");
const context_1 = require("../../../core/config/context");
const client_1 = require("@prisma/client");
const createNotificationDelivery = async (data) => {
    try {
        logger_1.default.debug('notification.delivery.create.start', { data });
        const parsed = (0, validate_1.validate)(delivery_schema_1.createNotificationDeliveryCommandSchema, data);
        const result = await db_1.default.notificationDelivery.create({
            data: parsed,
        });
        logger_1.default.info('notification.delivery.create.success', { deliveryId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationDelivery');
    }
};
exports.createNotificationDelivery = createNotificationDelivery;
const createManyDeliveries = async (data) => {
    try {
        logger_1.default.debug('notification.delivery.create.start', { data });
        const parsed = (0, validate_1.validate)(delivery_schema_1.createManyNotificationDeliveriesCommandSchema, data);
        const result = await db_1.default.notificationDelivery.createMany({
            data: parsed,
        });
        logger_1.default.info('notification.delivery.create.success', { count: result.count });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationDelivery');
    }
};
exports.createManyDeliveries = createManyDeliveries;
const getNotificationsDeliveryList = async (req) => {
    try {
        const { query, cursor, limit, sort } = req.query;
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const userId = (0, context_1.getSecureContext)()?.userId;
        const baseWhere = isAdmin
            ? (0, filter_parser_1.buildWhere)({ query, searchFields: ['title', 'body', 'userId'] })
            : {
                ...(0, filter_parser_1.buildWhere)({ query }),
                userId: userId,
                status: client_1.DeliveryStatus.SENT,
            };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, delivery_config_1.NOTIFICATION_DELIVERY_SORT_CFG, delivery_config_1.NOTIFICATION_DELIVERY_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const select = isAdmin
            ? undefined
            : {
                id: true,
                title: true,
                body: true,
                deepLink: true,
                imageUrl: true,
                sentAt: true,
                openedAt: true,
                topic: true,
            };
        const mapRow = isAdmin
            ? (row) => row
            : (row) => ({
                id: row.id,
                title: row.title,
                body: row.body,
                deepLink: row.deepLink,
                imageUrl: row.imageUrl,
                sentAt: row.sentAt,
                openedAt: row.openedAt,
                topic: row.topic,
            });
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.notificationDelivery.findMany,
            sortCfg: delivery_config_1.NOTIFICATION_DELIVERY_SORT_CFG,
            cursorDefaults: delivery_config_1.NOTIFICATION_DELIVERY_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            select,
            mapRow: mapRow,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationDelivery');
    }
};
exports.getNotificationsDeliveryList = getNotificationsDeliveryList;
const markNotificationAsRead = async (deliveryId) => {
    try {
        const context = (0, context_1.getSecureContext)();
        const userId = context?.userId;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const result = await db_1.default.notificationDelivery.updateMany({
            where: {
                id: deliveryId,
                userId: userId,
            },
            data: {
                openedAt: new Date(),
            },
        });
        if (result.count === 0) {
            throw new error_1.HttpError(404, 'Notification not found or does not belong to user');
        }
        logger_1.default.info('notification.delivery.markRead.success', { deliveryId, userId });
        return { success: true };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationDelivery');
    }
};
exports.markNotificationAsRead = markNotificationAsRead;
const markAllNotificationsAsRead = async () => {
    try {
        const context = (0, context_1.getSecureContext)();
        const userId = context?.userId;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const result = await db_1.default.notificationDelivery.updateMany({
            where: {
                userId: userId,
                openedAt: null,
                status: client_1.DeliveryStatus.SENT,
            },
            data: {
                openedAt: new Date(),
            },
        });
        logger_1.default.info('notification.delivery.markAllRead.success', { userId, count: result.count });
        return { count: result.count, success: true };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationDelivery');
    }
};
exports.markAllNotificationsAsRead = markAllNotificationsAsRead;
const deleteAllNotifications = async () => {
    try {
        const context = (0, context_1.getSecureContext)();
        const userId = context?.userId;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const result = await db_1.default.notificationDelivery.deleteMany({
            where: {
                userId: userId,
            },
        });
        logger_1.default.info('notification.delivery.deleteAll.success', { userId, count: result.count });
        return { count: result.count, success: true };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationDelivery');
    }
};
exports.deleteAllNotifications = deleteAllNotifications;
const getUnreadNotificationCount = async () => {
    try {
        const context = (0, context_1.getSecureContext)();
        const userId = context?.userId;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const count = await db_1.default.notificationDelivery.count({
            where: {
                userId: userId,
                openedAt: null,
                status: client_1.DeliveryStatus.SENT,
            },
        });
        return { count };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationDelivery');
    }
};
exports.getUnreadNotificationCount = getUnreadNotificationCount;
//# sourceMappingURL=delivery.service.js.map