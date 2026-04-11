"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNotificationCampaignRuns = exports.getDueCampaignsIds = exports.executeNotificationCampaign = exports.updateNotificationCampaign = exports.getNotificationCampaigns = exports.getNotificationCampaignById = exports.createNotificationCampaign = void 0;
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const campaign_schema_1 = require("./campaign.schema");
const db_1 = __importDefault(require("../../../core/config/db"));
const error_1 = require("../../../core/types/error");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const deployment_by_1 = require("../../../utils/deployment-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const filter_parser_1 = require("../../../utils/filter-parser");
const campaign_config_1 = require("./campaign.config");
const client_1 = require("@prisma/client");
const preference_service_1 = require("../preference/preference.service");
const device_service_1 = require("../device/device.service");
const template_service_1 = require("../template/template.service");
const delivery_service_1 = require("../delivery/delivery.service");
const createNotificationCampaign = async (data) => {
    try {
        logger_1.default.debug('notification.campaign.create.start', { data });
        const parsed = (0, validate_1.validate)(campaign_schema_1.createNotificationCampaignCommandSchema, data);
        const result = await db_1.default.notificationCampaign.create({
            data: parsed,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationCampaign');
    }
};
exports.createNotificationCampaign = createNotificationCampaign;
const getNotificationCampaignById = async (id) => {
    try {
        const result = await db_1.default.notificationCampaign.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, 'Notification campaign not found');
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationCampaign');
    }
};
exports.getNotificationCampaignById = getNotificationCampaignById;
const getNotificationCampaigns = async (req) => {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['name'],
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, campaign_config_1.NOTIFICATION_CAMPAIGN_SORT_CFG, campaign_config_1.NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.notificationCampaign.findMany,
            sortCfg: campaign_config_1.NOTIFICATION_CAMPAIGN_SORT_CFG,
            cursorDefaults: campaign_config_1.NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationCampaign');
    }
};
exports.getNotificationCampaigns = getNotificationCampaigns;
const updateNotificationCampaign = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(campaign_schema_1.updateNotificationCampaignCommandSchema, data);
        const result = await db_1.default.notificationCampaign.update({
            where: { id: parsed.id },
            data: parsed,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationCampaign');
    }
};
exports.updateNotificationCampaign = updateNotificationCampaign;
const executeNotificationCampaign = async (id) => {
    let run = undefined;
    try {
        logger_1.default.debug('notification.campaign.execute.start', { id });
        const { campaign, run: campaignRun } = await startNotificationCampaignRun(id);
        run = campaignRun;
        const eligibleUserIds = await (0, preference_service_1.getEligibleUserIdsForCampaign)({
            includeTopics: campaign.includeTopics,
            excludeTopics: campaign.excludeTopics,
        });
        const allDevices = await (0, device_service_1.getActiveDevicesForUsers)(eligibleUserIds);
        const userDeviceMap = new Map();
        allDevices.forEach(d => {
            const existing = userDeviceMap.get(d.userId) || [];
            existing.push(d);
            userDeviceMap.set(d.userId, existing);
        });
        const uniqueLocales = [...new Set(allDevices.map(d => d.locale))];
        if (uniqueLocales.length === 0)
            uniqueLocales.push('tr-TR');
        const contentMap = await (0, template_service_1.getRenderedTemplateMap)(campaign.templateId, uniqueLocales);
        const deliveriesToCreate = [];
        for (const userId of eligibleUserIds) {
            const userDevices = userDeviceMap.get(userId);
            if (userDevices && userDevices.length > 0) {
                userDevices.forEach(device => {
                    const content = contentMap.get(device.locale) ?? contentMap.get('tr-TR');
                    const title = campaign.titleOverride ?? content?.title;
                    const body = campaign.bodyOverride ?? content?.body;
                    if (title && body) {
                        deliveriesToCreate.push({
                            campaignId: campaign.id,
                            campaignRunId: campaignRun.id,
                            userId: userId,
                            deviceTokenId: device.id,
                            topic: client_1.NotificationTopic.MARKETING,
                            locale: device.locale,
                            timezone: device.timezone,
                            title: title,
                            body: body,
                            dataJson: campaign.data ?? content?.dataJson,
                            deepLink: campaign.deepLink ?? content?.deepLink,
                            imageUrl: campaign.imageUrl ?? content?.imageUrl,
                            sound: campaign.sound ?? content?.sound,
                            status: client_1.DeliveryStatus.QUEUED,
                        });
                    }
                });
            }
            else {
                const defaultLocale = 'tr-TR';
                const content = contentMap.get(defaultLocale);
                const title = campaign.titleOverride ?? content?.title;
                const body = campaign.bodyOverride ?? content?.body;
                if (title && body) {
                    deliveriesToCreate.push({
                        campaignId: campaign.id,
                        campaignRunId: campaignRun.id,
                        userId: userId,
                        deviceTokenId: null,
                        topic: client_1.NotificationTopic.MARKETING,
                        locale: defaultLocale,
                        timezone: 'Europe/Istanbul',
                        title: title,
                        body: body,
                        dataJson: campaign.data ?? content?.dataJson,
                        deepLink: campaign.deepLink ?? content?.deepLink,
                        imageUrl: campaign.imageUrl ?? content?.imageUrl,
                        sound: campaign.sound ?? content?.sound,
                        status: client_1.DeliveryStatus.QUEUED,
                    });
                }
            }
        }
        await (0, delivery_service_1.createManyDeliveries)(deliveriesToCreate);
        await endNotificationCampaignRun({
            runId: campaignRun.id,
            campaignId: campaign.id,
            targetCount: eligibleUserIds.length,
            sentCount: deliveriesToCreate.length,
            type: campaign.type,
        });
    }
    catch (error) {
        if (run) {
            await failNotificationCampaignRun(run, error);
        }
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationCampaign');
    }
};
exports.executeNotificationCampaign = executeNotificationCampaign;
const getDueCampaignsIds = async () => {
    const campaigns = await db_1.default.notificationCampaign.findMany({
        where: {
            status: client_1.CampaignStatus.SCHEDULED,
            scheduledAt: { lte: new Date() },
        },
        take: 100,
        select: { id: true },
    });
    return campaigns.map(campaign => campaign.id);
};
exports.getDueCampaignsIds = getDueCampaignsIds;
const startNotificationCampaignRun = async (campaignId) => {
    try {
        const campaign = await db_1.default.notificationCampaign.update({
            where: { id: campaignId, status: client_1.CampaignStatus.SCHEDULED },
            data: {
                status: client_1.CampaignStatus.RUNNING,
                startedAt: new Date(),
            },
        });
        const run = await db_1.default.campaignRun.create({
            data: {
                campaignId: campaignId,
                status: client_1.CampaignStatus.RUNNING,
                plannedAt: campaign.scheduledAt ?? new Date(),
            },
        });
        return { campaign, run };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationCampaign');
    }
};
const endNotificationCampaignRun = async (payload) => {
    const { runId, campaignId, targetCount, sentCount, type } = payload;
    await db_1.default.campaignRun.update({
        where: { id: runId },
        data: {
            status: client_1.CampaignStatus.COMPLETED,
            completedAt: new Date(),
            targetCount,
            sentCount,
        },
    });
    if (type !== client_1.CampaignType.RECURRING) {
        await db_1.default.notificationCampaign.update({
            where: { id: campaignId },
            data: { status: client_1.CampaignStatus.COMPLETED },
        });
    }
    else {
        await db_1.default.notificationCampaign.update({
            where: { id: campaignId },
            data: { status: client_1.CampaignStatus.SCHEDULED },
        });
    }
};
const failNotificationCampaignRun = async (run, error) => {
    try {
        await db_1.default.campaignRun.update({
            where: { id: run.id },
            data: {
                status: client_1.CampaignStatus.FAILED,
                completedAt: new Date(),
                lastError: error.message,
            },
        });
        await db_1.default.notificationCampaign.update({
            where: { id: run.campaignId },
            data: {
                status: client_1.CampaignStatus.FAILED,
                lastError: error.message,
            },
        });
    }
    catch (dbError) {
        logger_1.default.error('CRITICAL: Failed to fail campaign run', {
            runId: run.id,
            originalError: error.message,
            dbError,
        });
    }
};
const getNotificationCampaignRuns = async (req) => {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['name'],
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, campaign_config_1.NOTIFICATION_CAMPAIGN_RUN_SORT_CFG, campaign_config_1.NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.campaignRun.findMany,
            sortCfg: campaign_config_1.NOTIFICATION_CAMPAIGN_RUN_SORT_CFG,
            cursorDefaults: campaign_config_1.NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS,
            where: {
                ...baseWhere,
            },
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'NotificationCampaign');
    }
};
exports.getNotificationCampaignRuns = getNotificationCampaignRuns;
//# sourceMappingURL=campaign.service.js.map