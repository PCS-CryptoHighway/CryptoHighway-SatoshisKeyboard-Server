"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listFriendRequests = exports.listFriends = exports.rejectFriendRequest = exports.acceptFriendRequest = exports.getFriendRequest = exports.createFriendRequest = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const friend_schema_1 = require("./friend.schema");
const user_service_1 = require("../user/user.service");
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../core/config/logger"));
const cursor_helper_1 = require("../../utils/cursor-helper");
const friend_config_1 = require("./friend.config");
const deployment_by_1 = require("../../utils/deployment-by");
const filter_parser_1 = require("../../utils/filter-parser");
const notification_queue_1 = require("../notification/notification.queue");
const createFriendRequest = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(friend_schema_1.createFriendRequestCommandSchema, cmd);
        const user = await (0, user_service_1.getUserByUsername)(parsed.username);
        if (!user) {
            throw new error_1.HttpError(404, 'User not found');
        }
        if (user.id === parsed.requesterId) {
            throw new error_1.HttpError(400, 'You cannot add yourself as a friend');
        }
        const requesterUser = await db_1.default.user.findUnique({
            where: { id: parsed.requesterId },
            select: { username: true, name: true },
        });
        if (!requesterUser)
            throw new error_1.HttpError(404, 'Requester not found');
        const existingFriendRequest = await db_1.default.friendRequest.findFirst({
            where: {
                requesterId: parsed.requesterId,
                addresseeId: user.id,
                status: client_1.FriendRequestStatus.PENDING,
            },
        });
        if (existingFriendRequest) {
            throw new error_1.HttpError(400, 'Friend request already exists');
        }
        const addresseeAlreadyHasFriendRequest = await db_1.default.friendRequest.findFirst({
            where: {
                requesterId: user.id,
                addresseeId: parsed.requesterId,
                status: client_1.FriendRequestStatus.PENDING,
            },
        });
        if (addresseeAlreadyHasFriendRequest) {
            return await (0, exports.acceptFriendRequest)(addresseeAlreadyHasFriendRequest.id, parsed.requesterId);
        }
        const existing = await db_1.default.friendRequest.findUnique({
            where: {
                requesterId_addresseeId: {
                    requesterId: parsed.requesterId,
                    addresseeId: user.id,
                },
            },
        });
        if (existing && existing.status === client_1.FriendRequestStatus.PENDING) {
            throw new error_1.HttpError(400, 'Friend request already exists');
        }
        if (existing && existing.status === client_1.FriendRequestStatus.ACCEPTED) {
            throw new error_1.HttpError(400, 'You are already friends');
        }
        const friendRequest = await db_1.default.friendRequest.upsert({
            where: {
                requesterId_addresseeId: {
                    requesterId: parsed.requesterId,
                    addresseeId: user.id,
                },
            },
            update: {
                status: client_1.FriendRequestStatus.PENDING,
            },
            create: {
                requesterId: parsed.requesterId,
                addresseeId: user.id,
                status: client_1.FriendRequestStatus.PENDING,
            },
        });
        void (0, notification_queue_1.sendNotificationEvent)({
            userId: user.id,
            topic: client_1.NotificationTopic.SOCIAL,
            templateKey: 'friend_request_received',
            data: {
                username: requesterUser.username,
                path: 'friends',
            },
        });
        return friendRequest;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Friend');
    }
};
exports.createFriendRequest = createFriendRequest;
const getFriendRequest = async (requestId) => {
    try {
        const friendRequest = await db_1.default.friendRequest.findUnique({
            where: { id: requestId },
        });
        if (!friendRequest) {
            throw new error_1.HttpError(404, 'Friend request not found');
        }
        return friendRequest;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FriendRequest');
    }
};
exports.getFriendRequest = getFriendRequest;
const acceptFriendRequest = async (requestId, addresseeId) => {
    try {
        logger_1.default.info('friendRequest.accept.start', { requestId, addresseeId });
        const acceptingUser = await db_1.default.user.findUnique({
            where: { id: addresseeId },
            select: { username: true },
        });
        if (!acceptingUser)
            throw new error_1.HttpError(404, 'Accepting user not found');
        const result = await db_1.default.$transaction(async (tx) => {
            const friendRequest = await (0, exports.getFriendRequest)(requestId);
            if (friendRequest.addresseeId !== addresseeId) {
                throw new error_1.HttpError(403, 'You are not allowed to accept this friend request');
            }
            if (friendRequest.status !== client_1.FriendRequestStatus.PENDING) {
                throw new error_1.HttpError(409, 'Friend request is not pending');
            }
            const updated = await tx.friendRequest.update({
                where: { id: requestId },
                data: {
                    status: client_1.FriendRequestStatus.ACCEPTED,
                    actedAt: new Date(),
                    actedId: addresseeId,
                },
            });
            await tx.friend.create({
                data: { ownerId: friendRequest.requesterId, friendId: friendRequest.addresseeId },
            });
            await tx.friend.create({
                data: { ownerId: friendRequest.addresseeId, friendId: friendRequest.requesterId },
            });
            return updated;
        });
        logger_1.default.info('friendRequest.accept.success', { requestId, result });
        void (0, notification_queue_1.sendNotificationEvent)({
            userId: result.requesterId,
            topic: client_1.NotificationTopic.SOCIAL,
            templateKey: 'friend_request_accepted',
            data: {
                username: acceptingUser.username,
            },
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FriendRequest');
    }
};
exports.acceptFriendRequest = acceptFriendRequest;
const rejectFriendRequest = async (requestId, addresseeId) => {
    try {
        logger_1.default.debug('friendRequest.reject.start', { requestId });
        const result = await db_1.default.$transaction(async (tx) => {
            const friendRequest = await (0, exports.getFriendRequest)(requestId);
            if (friendRequest.addresseeId !== addresseeId) {
                throw new error_1.HttpError(403, 'You are not allowed to reject this friend request');
            }
            if (friendRequest.status !== client_1.FriendRequestStatus.PENDING) {
                throw new error_1.HttpError(409, 'Friend request is not pending');
            }
            const updated = await tx.friendRequest.update({
                where: { id: requestId },
                data: { status: client_1.FriendRequestStatus.REJECTED, actedAt: new Date(), actedId: addresseeId },
            });
            return updated;
        });
        logger_1.default.info('friendRequest.reject.success', { requestId, result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FriendRequest');
    }
};
exports.rejectFriendRequest = rejectFriendRequest;
const listFriends = async (ownerId, req) => {
    try {
        logger_1.default.debug('friend.list.start', { ownerId, req });
        const { search, query, cursor, limit, sort } = req.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['username'],
        });
        const where = {
            ...baseWhere,
            ownerId,
        };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, friend_config_1.FRIEND_SORT_CFG, friend_config_1.FRIEND_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.friend.findMany({
                ...args,
                include: { friend: true },
            }),
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            sortCfg: friend_config_1.FRIEND_SORT_CFG,
            cursorDefaults: friend_config_1.FRIEND_CURSOR_DEFAULTS,
            mapRow: row => ({
                id: row.friend.id,
                username: row.friend.username,
                name: row.friend.name,
                avatarUrl: row.friend.avatarUrl,
                createdAt: row.friend.createdAt.toISOString(),
            }),
        });
        logger_1.default.info('friend.list.success', { ownerId, result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Friend');
    }
};
exports.listFriends = listFriends;
const listFriendRequests = async (addresseeId, req) => {
    try {
        logger_1.default.debug('friendRequests.list.start', { addresseeId, req });
        const { search, query, cursor, limit, sort } = req.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['username'],
        });
        const where = {
            ...baseWhere,
            addresseeId,
        };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, friend_config_1.FRIEND_SORT_CFG, friend_config_1.FRIEND_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.friendRequest.findMany({
                ...args,
                include: { requester: true },
            }),
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            sortCfg: friend_config_1.FRIEND_SORT_CFG,
            cursorDefaults: friend_config_1.FRIEND_CURSOR_DEFAULTS,
            mapRow: row => ({
                id: row.id,
                username: row.requester.username,
                name: row.requester.name,
                avatarUrl: row.requester.avatarUrl,
                createdAt: row.requester.createdAt.toISOString(),
                status: row.status,
            }),
        });
        logger_1.default.info('friend.list.success', { addresseeId, result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Friend');
    }
};
exports.listFriendRequests = listFriendRequests;
//# sourceMappingURL=friend.service.js.map