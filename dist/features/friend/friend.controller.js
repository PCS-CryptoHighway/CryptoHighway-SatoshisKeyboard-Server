"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listFriendRequestsHandler = exports.listFriendsHandler = exports.rejectFriendRequestHandler = exports.acceptFriendRequestHandler = exports.createFriendRequestHandler = void 0;
const friend_service_1 = require("./friend.service");
const schema_1 = require("../../core/types/schema");
const error_1 = require("../../core/types/error");
const createFriendRequestHandler = async (req, res, next) => {
    try {
        const { username } = req.body;
        const command = {
            username,
            requesterId: req.user?.uid,
        };
        const result = await (0, friend_service_1.createFriendRequest)(command);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createFriendRequestHandler = createFriendRequestHandler;
const acceptFriendRequestHandler = async (req, res, next) => {
    try {
        const { id: requestId } = req.params;
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const result = await (0, friend_service_1.acceptFriendRequest)(requestId, userId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.acceptFriendRequestHandler = acceptFriendRequestHandler;
const rejectFriendRequestHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const { id: requestId } = req.params;
        const result = await (0, friend_service_1.rejectFriendRequest)(requestId, userId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.rejectFriendRequestHandler = rejectFriendRequestHandler;
const listFriendsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, friend_service_1.listFriends)(userId, query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listFriendsHandler = listFriendsHandler;
const listFriendRequestsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, friend_service_1.listFriendRequests)(userId, query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listFriendRequestsHandler = listFriendRequestsHandler;
//# sourceMappingURL=friend.controller.js.map