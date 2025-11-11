"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateNotificationCampaignCommandSchema = exports.updateNotificationCampaignRequestSchema = exports.createNotificationCampaignCommandSchema = exports.createNotificationCampaignRequestSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = __importDefault(require("zod"));
const zod_2 = require("../../../utils/zod");
const cron_parser_1 = require("cron-parser");
const time_1 = require("../../../utils/time");
exports.createNotificationCampaignRequestSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().min(1, 'Name is required'),
        type: zod_1.default.nativeEnum(client_1.CampaignType).optional(),
        status: zod_1.default.enum([client_1.CampaignStatus.SCHEDULED, client_1.CampaignStatus.DRAFT]).optional(),
        scheduledAt: zod_1.default.string().datetime({ message: 'Invalid datetime string.' }).optional(),
        cron: zod_1.default.string().optional(),
        tz: zod_1.default.string().refine(time_1.isValidTimeZone, 'Invalid IANA timezone string.').optional(),
        audienceFilter: zod_1.default.any().optional(),
        includeTopics: zod_1.default.array(zod_1.default.nativeEnum(client_1.NotificationTopic)).optional(),
        excludeTopics: zod_1.default.array(zod_1.default.nativeEnum(client_1.NotificationTopic)).optional(),
        templateId: zod_1.default.string().optional(),
        titleOverride: zod_1.default.string().optional(),
        bodyOverride: zod_1.default.string().optional(),
        data: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
        deepLink: zod_1.default.string().optional(),
        imageUrl: zod_1.default.string().optional(),
        sound: zod_1.default.string().optional(),
    })
        .refine(data => {
        if (data.cron) {
            try {
                cron_parser_1.CronExpressionParser.parse(data.cron, { tz: data.tz });
                return true;
            }
            catch (e) {
                return false;
            }
        }
        return true;
    }, {
        message: 'Invalid cron expression or timezone.',
        path: ['cron'],
    })
        .refine(data => {
        if (data.type === client_1.CampaignType.RECURRING) {
            return !!data.cron;
        }
        return true;
    }, {
        message: 'Recurring campaigns must have a `cron` expression.',
        path: ['cron'],
    })
        .refine(data => {
        if (data.type !== client_1.CampaignType.RECURRING && data.cron) {
            return false;
        }
        return true;
    }, {
        message: 'Cron expression is only allowed for RECURRING campaigns.',
        path: ['cron'],
    }),
});
exports.createNotificationCampaignCommandSchema = zod_1.default
    .object({
    name: zod_1.default.string(),
    type: zod_1.default.nativeEnum(client_1.CampaignType).optional(),
    status: zod_1.default.enum([client_1.CampaignStatus.SCHEDULED, client_1.CampaignStatus.DRAFT]).optional(),
    scheduledAt: zod_1.default.string().datetime().optional(),
    cron: zod_1.default.string().optional(),
    tz: zod_1.default.string().optional(),
    audienceFilter: zod_1.default.any().optional(),
    includeTopics: zod_1.default.array(zod_1.default.nativeEnum(client_1.NotificationTopic)).optional(),
    excludeTopics: zod_1.default.array(zod_1.default.nativeEnum(client_1.NotificationTopic)).optional(),
    templateId: zod_1.default.string().optional(),
    titleOverride: zod_1.default.string().optional(),
    bodyOverride: zod_1.default.string().optional(),
    data: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
    deepLink: zod_1.default.string().optional(),
    imageUrl: zod_1.default.string().optional(),
    sound: zod_1.default.string().optional(),
    createdById: zod_1.default.string().optional(),
})
    .transform((data, ctx) => {
    const finalType = data.type ?? client_1.CampaignType.ONE_OFF;
    const finalStatus = data.status ?? client_1.CampaignStatus.SCHEDULED;
    const finalTz = data.tz ?? 'UTC';
    let finalIncludeTopics = data.includeTopics;
    if (!finalIncludeTopics || finalIncludeTopics.length === 0) {
        finalIncludeTopics = [client_1.NotificationTopic.MARKETING];
    }
    if (finalStatus === client_1.CampaignStatus.SCHEDULED && finalType === client_1.CampaignType.RECURRING) {
        if (!data.cron) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                message: 'Recurring scheduled campaigns must have a `cron` expression.',
                path: ['cron'],
            });
            return zod_1.default.NEVER;
        }
        try {
            cron_parser_1.CronExpressionParser.parse(data.cron, { tz: finalTz });
        }
        catch (e) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                message: 'Invalid cron expression.',
                path: ['cron'],
            });
            return zod_1.default.NEVER;
        }
    }
    let finalScheduledAt = null;
    let finalCron = data.cron || null;
    if (finalStatus === client_1.CampaignStatus.SCHEDULED) {
        if (finalType === client_1.CampaignType.RECURRING) {
            const interval = cron_parser_1.CronExpressionParser.parse(data.cron, { tz: finalTz });
            finalScheduledAt = interval.next().toDate();
        }
        else {
            finalCron = null;
            const parsedDate = data.scheduledAt ? new Date(data.scheduledAt) : null;
            if (parsedDate && parsedDate.getTime() > Date.now()) {
                finalScheduledAt = parsedDate;
            }
            else {
                finalScheduledAt = new Date();
            }
        }
    }
    return {
        name: data.name,
        type: finalType,
        status: finalStatus,
        scheduledAt: finalScheduledAt,
        cron: finalCron,
        tz: finalTz,
        audienceFilter: data.audienceFilter,
        includeTopics: finalIncludeTopics,
        excludeTopics: data.excludeTopics,
        templateId: data.templateId,
        titleOverride: data.titleOverride,
        bodyOverride: data.bodyOverride,
        data: data.data,
        deepLink: data.deepLink,
        imageUrl: data.imageUrl,
        sound: data.sound,
        createdById: data.createdById,
    };
});
exports.updateNotificationCampaignRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string().optional(),
        type: zod_1.default.nativeEnum(client_1.CampaignType).optional(),
        status: zod_1.default.nativeEnum(client_1.CampaignStatus).optional(),
        scheduledAt: zod_1.default.string().datetime().optional(),
        cron: zod_1.default.string().optional(),
        tz: zod_1.default.string().optional(),
    }),
});
exports.updateNotificationCampaignCommandSchema = zod_1.default.object({
    id: zod_1.default.string().min(1, 'ID is required'),
    name: zod_1.default.string().optional(),
    type: zod_1.default.nativeEnum(client_1.CampaignType).optional(),
    status: zod_1.default.nativeEnum(client_1.CampaignStatus).optional(),
    scheduledAt: zod_1.default.string().datetime().optional(),
    cron: zod_1.default.string().optional(),
    tz: zod_1.default.string().optional(),
});
//# sourceMappingURL=campaign.schema.js.map