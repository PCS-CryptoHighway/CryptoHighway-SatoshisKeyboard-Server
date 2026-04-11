"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getEligibleUserIdsForCampaign = exports.checkUserNotificationPreference = exports.getUserNotificationPreference = exports.createOrUpdateUserNotificationPreference = void 0;
const error_1 = require("../../../core/types/error");
const validate_1 = require("../../../utils/validate");
const preference_schema_1 = require("./preference.schema");
const problems_1 = require("../../../utils/problems");
const db_1 = __importDefault(require("../../../core/config/db"));
const client_1 = require("@prisma/client");
const createOrUpdateUserNotificationPreference = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(preference_schema_1.createUserNotificationPreferenceCommandSchema, data);
        const result = await db_1.default.userNotificationPreference.upsert({
            where: { userId: parsed.userId },
            create: parsed,
            update: parsed,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserNotificationPreference');
    }
};
exports.createOrUpdateUserNotificationPreference = createOrUpdateUserNotificationPreference;
const getUserNotificationPreference = async (userId) => {
    try {
        const result = await db_1.default.userNotificationPreference.findUnique({
            where: { userId },
        });
        if (!result)
            return await (0, exports.createOrUpdateUserNotificationPreference)({
                userId: userId,
                pushEnabled: true,
                locale: 'tr-TR',
                timezone: 'Europe/Istanbul',
                allowedTopics: [
                    client_1.NotificationTopic.SYSTEM,
                    client_1.NotificationTopic.MARKETPLACE,
                    client_1.NotificationTopic.TRADE,
                    client_1.NotificationTopic.MARKETING,
                    client_1.NotificationTopic.SOCIAL,
                    client_1.NotificationTopic.SIGNAL,
                ],
            });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserNotificationPreference');
    }
};
exports.getUserNotificationPreference = getUserNotificationPreference;
const checkUserNotificationPreference = async (userId, preference) => {
    try {
        const result = await db_1.default.userNotificationPreference.findUnique({
            where: { userId },
        });
        // SIGNAL topic can never be disabled
        if (preference === client_1.NotificationTopic.SIGNAL)
            return true;
        if (!result) {
            await (0, exports.createOrUpdateUserNotificationPreference)({
                userId: userId,
                pushEnabled: true,
                locale: 'tr-TR',
                timezone: 'Europe/Istanbul',
                allowedTopics: [
                    client_1.NotificationTopic.SYSTEM,
                    client_1.NotificationTopic.MARKETPLACE,
                    client_1.NotificationTopic.TRADE,
                    client_1.NotificationTopic.MARKETING,
                    client_1.NotificationTopic.SOCIAL,
                    client_1.NotificationTopic.SIGNAL,
                ],
            });
            return true;
        }
        const isAllowed = result.allowedTopics.includes(preference);
        return isAllowed;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserNotificationPreference');
    }
};
exports.checkUserNotificationPreference = checkUserNotificationPreference;
const getEligibleUserIdsForCampaign = async (payload) => {
    const whereClause = {
        pushEnabled: true,
    };
    if (payload.includeTopics && payload.includeTopics.length > 0) {
        whereClause.allowedTopics = {
            hasSome: payload.includeTopics,
        };
    }
    if (payload.excludeTopics && payload.excludeTopics.length > 0) {
        whereClause.NOT = {
            allowedTopics: {
                hasSome: payload.excludeTopics,
            },
        };
    }
    try {
        const preferences = await db_1.default.userNotificationPreference.findMany({
            where: whereClause,
            select: {
                userId: true,
            },
        });
        return preferences.map(p => p.userId);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserNotificationPreference');
    }
};
exports.getEligibleUserIdsForCampaign = getEligibleUserIdsForCampaign;
//# sourceMappingURL=preference.service.js.map