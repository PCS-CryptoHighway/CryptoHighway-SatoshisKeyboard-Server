"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mineHandler = exports.submitScoreHandler = exports.startGameHandler = exports.getRoomListHandler = exports.getParticipantHandler = exports.getRoomHandler = exports.changeHostHandler = exports.cancelRoomHandler = exports.leaveRoomHandler = exports.joinRoomHandler = exports.createRoomHandler = void 0;
const room_service_1 = require("./room.service");
const error_1 = require("../../../../core/types/error");
const schema_1 = require("../../../../core/types/schema");
const createRoomHandler = async (req, res, next) => {
    try {
        const { gameId, photonRoomId, items, actorNumber } = req.body;
        const command = {
            hostId: req.user?.uid,
            gameId,
            photonRoomId,
            items,
            actorNumber,
        };
        const room = await (0, room_service_1.createRoom)(command);
        res.status(201).json({ data: room });
    }
    catch (error) {
        next(error);
    }
};
exports.createRoomHandler = createRoomHandler;
const joinRoomHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { items, actorNumber } = req.body;
        const userId = req.user?.uid;
        await (0, room_service_1.joinRoom)({ photonRoomId: id, userId, items, actorNumber });
        res.status(200).json({ message: 'Joined room successfully' });
    }
    catch (error) {
        next(error);
    }
};
exports.joinRoomHandler = joinRoomHandler;
const leaveRoomHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user?.uid;
        await (0, room_service_1.leaveRoom)({ photonRoomId: id, userId });
        res.status(204).json({ message: 'Left room successfully' });
    }
    catch (error) {
        next(error);
    }
};
exports.leaveRoomHandler = leaveRoomHandler;
const cancelRoomHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        await (0, room_service_1.cancelRoom)({ photonRoomId: id, userId: req.user?.uid });
        res.status(204).json({ message: 'Cancelled room successfully' });
    }
    catch (error) {
        next(error);
    }
};
exports.cancelRoomHandler = cancelRoomHandler;
const changeHostHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user?.uid;
        const room = await (0, room_service_1.changeHost)({ photonRoomId: id, newHostUserId: userId });
        res.status(200).json({ data: room });
    }
    catch (error) {
        next(error);
    }
};
exports.changeHostHandler = changeHostHandler;
const getRoomHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const room = await (0, room_service_1.getRoomByPhotonId)(id);
        res.status(200).json({ data: room });
    }
    catch (error) {
        next(error);
    }
};
exports.getRoomHandler = getRoomHandler;
const getParticipantHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const participant = await (0, room_service_1.getRoomParticipantByPhotonRoomIdAndUserId)(id, userId);
        res.status(200).json({ data: participant });
    }
    catch (error) {
        next(error);
    }
};
exports.getParticipantHandler = getParticipantHandler;
const getRoomListHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const rooms = await (0, room_service_1.listRoom)(query);
        res.status(200).json(rooms);
    }
    catch (error) {
        next(error);
    }
};
exports.getRoomListHandler = getRoomListHandler;
const startGameHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user?.uid;
        const room = await (0, room_service_1.startGame)({ photonRoomId: id, userId });
        res.status(200).json({ data: room });
    }
    catch (error) {
        next(error);
    }
};
exports.startGameHandler = startGameHandler;
const submitScoreHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user?.uid;
        const room = await (0, room_service_1.submitScore)({
            photonRoomId: id,
            userId,
            score: req.body.score,
            players: req.body.players,
        });
        res.status(200).json({ data: room });
    }
    catch (error) {
        next(error);
    }
};
exports.submitScoreHandler = submitScoreHandler;
const mineHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user?.uid;
        const { tier, usdMultiplier, dimension } = req.body;
        await (0, room_service_1.mine)({ photonRoomId: id, tier, userId, usdMultiplier, dimension });
        res.status(204).json();
    }
    catch (error) {
        next(error);
    }
};
exports.mineHandler = mineHandler;
//# sourceMappingURL=room.controller.js.map