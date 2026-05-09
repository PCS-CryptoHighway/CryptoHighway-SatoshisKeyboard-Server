"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUser = createUser;
exports.getUser = getUser;
exports.updateUser = updateUser;
exports.deleteUser = deleteUser;
exports.listUsers = listUsers;
exports.getUserMemoryCore = getUserMemoryCore;
exports.getUserByUsername = getUserByUsername;
exports.existsByUsername = existsByUsername;
exports.existsByEmail = existsByEmail;
exports.getUserCount = getUserCount;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const error_1 = require("../../core/types/error");
const user_schema_1 = require("./user.schema");
const validate_1 = require("../../utils/validate");
const problems_1 = require("../../utils/problems");
const client_1 = require("@prisma/client");
const permission_service_1 = require("../../core/services/permission.service");
const role_service_1 = require("../role/role.service");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
const filter_parser_1 = require("../../utils/filter-parser");
const deployment_by_1 = require("../../utils/deployment-by");
const user_config_1 = require("./user.config");
const cursor_helper_1 = require("../../utils/cursor-helper");
const preference_service_1 = require("../notification/preference/preference.service");
const reward_queue_1 = require("../reward/reward.queue");
const context_1 = require("../../core/config/context");
const avatar_service_1 = require("../avatar/avatar.service");
async function createUser(data) {
    try {
        logger_1.default.info('user.create.start', { data });
        const result = await db_1.default.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: {
                    ...data,
                    avatarUrl: data.avatarUrl ?? avatar_service_1.getDefaultAvatar,
                },
            });
            logger_1.default.info('user.created', { user });
            await (0, role_service_1.assignRole)({ userId: user.id, roleName: 'USER', assignedBy: user.id }, tx);
            await (0, memoryCore_service_1.createMemoryCore)(user.id, tx);
            // Not: Early adopter Basic subscription grant'ı `handleUserCreated` → `tryGrantEarlyUserReward`
            // üzerinden çalışır (features/reward/early-user-reward.service.ts). Burada ayrı grant yolu YOK.
            // EarlyUserReward tablosu unique(userId) ile idempotency sağlar; tx.user.count() kullanmıyoruz
            // (race-safe değildi, duplicate yol yaratıyordu).
            logger_1.default.info('user.create.end');
            return { data: user };
        });
        (0, preference_service_1.createOrUpdateUserNotificationPreference)({
            userId: result.data.id,
            pushEnabled: true,
            locale: 'tr-TR',
            timezone: 'Europe/Istanbul',
            allowedTopics: [
                client_1.NotificationTopic.SYSTEM,
                client_1.NotificationTopic.MARKETPLACE,
                client_1.NotificationTopic.TRADE,
                client_1.NotificationTopic.MARKETING,
                client_1.NotificationTopic.SOCIAL,
            ],
        }).catch(error => {
            logger_1.default.error('user.create.notification.preference.error', { error });
        });
        // Yeni kullanıcı için reward kampanyasını tetikleyen event
        (0, reward_queue_1.sendRewardEvent)({ type: 'USER_CREATED', userId: result.data.id }).catch(error => {
            logger_1.default.error('user.create.reward.event.error', { error });
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User');
    }
}
async function getUser(id) {
    try {
        logger_1.default.debug('user.get.start', { id });
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        if (!isAdmin && id !== (0, context_1.getSecureContext)()?.userId) {
            throw new error_1.HttpError(403, 'Forbidden', { reason: 'NOT_ALLOWED' });
        }
        const lastLoginAt = new Date();
        // Kullanıcı var mı kontrol et — yoksa 404
        const exists = await db_1.default.user.findUnique({ where: { id }, select: { id: true } });
        if (!exists) {
            throw new error_1.HttpError(404, 'User not found');
        }
        const user = await db_1.default.user.update({
            where: { id },
            data: { lastLoginAt },
            include: {
                userRoles: { include: { role: true } },
                userSubscriptions: {
                    include: {
                        subscriptionPlan: true,
                    },
                },
            },
        });
        logger_1.default.info('user.get.success', { id: user.id, lastLoginAt });
        const formattedUser = {
            ...user,
            roles: user.userRoles.map(ur => ur.role.name),
            subscriptions: user.userSubscriptions.map(sub => ({
                id: sub.id,
                planName: sub.subscriptionPlan.name,
                status: sub.status,
                startsAt: sub.startsAt,
                expiresAt: sub.expiresAt,
                isAutoRenewing: sub.isAutoRenewing,
                tierLevel: sub.subscriptionPlan.tierLevel,
            })),
        };
        // Remove the raw relation from the response
        const { userRoles, userSubscriptions, ...userWithoutRelations } = formattedUser;
        return { data: { ...userWithoutRelations, subscriptions: formattedUser.subscriptions } };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User');
    }
}
async function updateUser(data) {
    const { id, ...updateFields } = data;
    try {
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        if (!isAdmin && id !== (0, context_1.getSecureContext)()?.userId) {
            throw new error_1.HttpError(403, 'Forbidden', { reason: 'NOT_ALLOWED' });
        }
        const { roles, ...updateFields } = data;
        logger_1.default.debug('user.update.start', { id: data.id });
        (0, validate_1.validate)(user_schema_1.updateUserCommandSchema, data);
        const result = await db_1.default.user.update({
            where: { id: data.id },
            data: {
                ...updateFields, // Use updateFields here
                ...(roles
                    ? {
                        userRoles: {
                            deleteMany: {},
                            create: roles.map(roleName => ({
                                role: { connect: { name: roleName } },
                            })),
                        },
                    }
                    : {}),
            },
            include: { userRoles: { include: { role: true } } },
        });
        logger_1.default.info('user.update.success', { id, email: result.email });
        return { data: result };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User');
    }
}
async function deleteUser(id) {
    try {
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        if (!isAdmin && id !== (0, context_1.getSecureContext)()?.userId) {
            throw new error_1.HttpError(403, 'Forbidden', { reason: 'NOT_ALLOWED' });
        }
        logger_1.default.debug('user.delete.start', { id });
        await db_1.default.user.delete({ where: { id: id } });
        logger_1.default.info('user.delete.success', { id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User');
    }
}
async function listUsers(req) {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        logger_1.default.debug('user.list.start', {
            search,
            query,
            cursor,
            limit,
            sort,
        });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: [],
        });
        const where = {
            ...baseWhere,
        };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, user_config_1.USER_SORT_CFG, user_config_1.USER_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.user.findMany({ ...args }),
            sortCfg: user_config_1.USER_SORT_CFG,
            cursorDefaults: user_config_1.USER_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('user.list.success.cursor', {
            result,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User');
    }
}
async function getUserMemoryCore(id) {
    try {
        logger_1.default.debug('user.memoryCore.get.start', { id });
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        if (!isAdmin && id !== (0, context_1.getSecureContext)()?.userId) {
            throw new error_1.HttpError(403, 'Forbidden', { reason: 'NOT_ALLOWED' });
        }
        let memoryCore = await db_1.default.memoryCore.findUnique({
            where: { userId: id },
        });
        if (!memoryCore) {
            await (0, memoryCore_service_1.createMemoryCore)(id);
        }
        const memoryCoreWithBtc = await (0, memoryCore_service_1.getMemoryCoreByUserId)(id);
        logger_1.default.info('user.memoryCore.get.success', { id, found: Boolean(memoryCoreWithBtc) });
        return { data: memoryCoreWithBtc };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User');
    }
}
async function getUserByUsername(username) {
    return await db_1.default.user.findUnique({
        where: { username },
    });
}
async function existsByUsername(username) {
    const user = await db_1.default.user.findUnique({
        where: { username },
        select: { id: true },
    });
    return Boolean(user);
}
async function existsByEmail(email) {
    const user = await db_1.default.user.findUnique({
        where: { email },
        select: { id: true },
    });
    return Boolean(user);
}
async function getUserCount() {
    try {
        logger_1.default.debug('user.count.start');
        const count = await db_1.default.user.count();
        logger_1.default.info('user.count.success', { count });
        return count;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User.count');
    }
}
//# sourceMappingURL=user.service.js.map