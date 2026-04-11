"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRenderedTemplateMap = exports.getNotificationTemplateByKey = exports.getNotificationTemplateById = exports.getNotificationVariantTemplates = exports.getNotificationTemplates = exports.createNotificationTemplateVariant = exports.createNotificationTemplate = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const template_schema_1 = require("./template.schema");
const deployment_by_1 = require("../../../utils/deployment-by");
const template_config_1 = require("./template.config");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const filter_parser_1 = require("../../../utils/filter-parser");
const client_1 = require("@prisma/client");
const createNotificationTemplate = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(template_schema_1.createNotificationTemplateCommandSchema, data);
        const result = await db_1.default.notificationTemplate.create({
            data: { ...parsed, data: parsed.data ?? client_1.Prisma.JsonNull },
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationTemplate');
    }
};
exports.createNotificationTemplate = createNotificationTemplate;
const createNotificationTemplateVariant = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(template_schema_1.createNotificationTemplateVariantCommandSchema, data);
        const result = await db_1.default.templateVariant.create({
            data: { ...parsed, data: parsed.data ?? client_1.Prisma.JsonNull },
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TemplateVariant');
    }
};
exports.createNotificationTemplateVariant = createNotificationTemplateVariant;
const getNotificationTemplates = async (request) => {
    try {
        logger_1.default.debug('notification.template.get.start', { request });
        const { cursor, limit, sort, query, search } = request.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['key', 'title', 'body'],
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, template_config_1.NOTIFICATION_TEMPLATE_SORT_CFG, template_config_1.NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.notificationTemplate.findMany,
            sortCfg: template_config_1.NOTIFICATION_TEMPLATE_SORT_CFG,
            cursorDefaults: template_config_1.NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('notification.template.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationTemplate');
    }
};
exports.getNotificationTemplates = getNotificationTemplates;
const getNotificationVariantTemplates = async (request, templateId) => {
    try {
        logger_1.default.debug('notification.template.get.start', { request, templateId });
        const { cursor, limit, sort, query, search } = request.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['locale', 'title', 'body'],
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, template_config_1.NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG, template_config_1.NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.templateVariant.findMany,
            sortCfg: template_config_1.NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG,
            cursorDefaults: template_config_1.NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS,
            where: {
                ...baseWhere,
                templateId,
            },
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('notification.template.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationTemplate');
    }
};
exports.getNotificationVariantTemplates = getNotificationVariantTemplates;
const getNotificationTemplateById = async (id) => {
    try {
        logger_1.default.debug('notification.template.get.start', { id });
        const result = await db_1.default.notificationTemplate.findUnique({
            where: { id },
            include: {
                variants: true,
            },
        });
        if (!result)
            throw new error_1.HttpError(404, `Notification template with id: ${id} not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationTemplate');
    }
};
exports.getNotificationTemplateById = getNotificationTemplateById;
const getNotificationTemplateByKey = async (key) => {
    try {
        logger_1.default.debug('notification.template.get.start', { key });
        const result = await db_1.default.notificationTemplate.findUnique({
            where: { key },
            include: {
                variants: true,
            },
        });
        if (!result)
            throw new error_1.HttpError(404, `Notification template with key: ${key} not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationTemplate');
    }
};
exports.getNotificationTemplateByKey = getNotificationTemplateByKey;
const getRenderedTemplateMap = async (templateId, locales) => {
    const contentMap = new Map();
    if (!templateId) {
        return contentMap;
    }
    const template = await db_1.default.notificationTemplate.findUnique({
        where: { id: templateId },
        include: {
            variants: {
                where: {
                    locale: { in: locales },
                },
            },
        },
    });
    if (!template) {
        return contentMap;
    }
    const defaultContent = {
        title: template.title,
        body: template.body,
        dataJson: template.data,
        deepLink: template.deepLink,
        imageUrl: template.imageUrl,
        sound: template.sound,
    };
    const variantsMap = new Map(template.variants.map(v => [v.locale, v]));
    for (const locale of locales) {
        const variant = variantsMap.get(locale);
        if (variant) {
            contentMap.set(locale, {
                title: variant.title,
                body: variant.body,
                dataJson: variant.data,
                deepLink: variant.deepLink,
                imageUrl: variant.imageUrl,
                sound: variant.sound,
            });
        }
        else {
            contentMap.set(locale, defaultContent);
        }
    }
    return contentMap;
};
exports.getRenderedTemplateMap = getRenderedTemplateMap;
//# sourceMappingURL=template.service.js.map