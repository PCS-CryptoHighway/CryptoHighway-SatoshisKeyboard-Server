"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRoomParticipantByRoomIdAndUserId = exports.getRoomByHostId = exports.getRoomByPhotonId = exports.changeHost = exports.cancelRoom = exports.leaveRoom = exports.joinRoom = exports.createRoom = void 0;
exports.listRoom = listRoom;
const db_1 = __importDefault(require("../../../core/config/db"));
const error_1 = require("../../../core/types/error");
const validate_1 = require("../../../utils/validate");
const problems_1 = require("../../../utils/problems");
const room_schema_1 = require("./room.schema");
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const filter_parser_1 = require("../../../utils/filter-parser");
const order_by_1 = require("../../../utils/order-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const room_config_1 = require("./room.config");
const permission_service_1 = require("../../../core/services/permission.service");
const user_item_service_1 = require("../../user/item/user.item.service");
const getRoomSelect = {
    id: true,
    hostId: true,
    gameId: true,
    photonRoomId: true,
    maxPlayers: true,
};
const createRoom = async (cmd) => {
    try {
        const data = (0, validate_1.validate)(room_schema_1.createRoomCommandSchema, cmd);
        const newRoom = await db_1.default.$transaction(async (tx) => {
            const existingRoom = await (0, exports.getRoomByHostId)(data.hostId, tx);
            if (existingRoom) {
                throw new error_1.HttpError(409, 'Host already has an active room.');
            }
            const room = await tx.room.create({
                data: {
                    hostId: data.hostId,
                    gameId: data.gameId,
                    photonRoomId: data.photonRoomId,
                },
                select: getRoomSelect,
            });
            await (0, exports.joinRoom)({ photonRoomId: room.photonRoomId, userId: data.hostId, items: data.items }, tx);
            return room;
        });
        return newRoom;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.createRoom = createRoom;
const joinRoom = async (cmd, tx = db_1.default) => {
    try {
        const { photonRoomId, userId, items } = (0, validate_1.validate)(room_schema_1.joinRoomCommandSchema, cmd);
        const room = await (0, exports.getRoomByPhotonId)(photonRoomId, tx);
        // kapasite kontrolü (race condition’lar için DB tarafında ek guardrail önerdim, aşağıda)
        if (room.players >= room.maxPlayers) {
            throw new error_1.HttpError(400, 'Room is full.');
        }
        // items = userItemId[] varsayımıyla
        const userItems = await validateAndGetEquipmentItems({ userId, gameId: room.gameId, itemIds: items }, tx);
        const participant = await tx.participant.create({
            data: {
                roomId: room.id,
                userId,
                equipmentItems: {
                    // ÖNEMLİ: connect değil create
                    create: userItems.map(ui => ({
                        userItem: { connect: { id: ui.userItemId } }, // FK: ParticipantEquipmentItem.userItemId
                    })),
                },
            },
            include: {
                equipmentItems: {
                    include: { userItem: { select: { id: true, itemId: true, quantity: true } } },
                },
            },
        });
        return participant;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Participant');
    }
};
exports.joinRoom = joinRoom;
const leaveRoom = async (cmd, tx = db_1.default) => {
    try {
        const { photonRoomId, userId } = (0, validate_1.validate)(room_schema_1.leaveRoomCommandSchema, cmd);
        const room = await (0, exports.getRoomByPhotonId)(photonRoomId, tx);
        if (room.hostId === userId) {
            if (room.players > 1) {
                await tx.participant.delete({
                    where: {
                        roomId_userId: { roomId: room.id, userId },
                    },
                });
                return;
            }
            else {
                await (0, exports.cancelRoom)({ photonRoomId, userId }, tx);
                return;
            }
        }
        else {
            await tx.participant.delete({
                where: {
                    roomId_userId: { roomId: room.id, userId },
                },
            });
            return;
        }
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Participant');
    }
};
exports.leaveRoom = leaveRoom;
const cancelRoom = async (cmd, tx = db_1.default) => {
    try {
        const { photonRoomId, userId } = (0, validate_1.validate)(room_schema_1.cancelRoomCommandSchema, cmd);
        const room = await (0, exports.getRoomByPhotonId)(photonRoomId, tx);
        if (room.hostId !== userId) {
            throw new error_1.HttpError(403, 'Forbidden: Only the host can cancel the room.');
        }
        await tx.room.update({
            where: { id: room.id },
            data: {
                status: client_1.RoomStatus.CANCELLED,
                cancelledAt: new Date(),
            },
        });
        return;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.cancelRoom = cancelRoom;
const changeHost = async (cmd, tx = db_1.default) => {
    try {
        const { photonRoomId, newHostUserId } = (0, validate_1.validate)(room_schema_1.changeHostCommandSchema, cmd);
        const room = await (0, exports.getRoomByPhotonId)(photonRoomId, tx);
        const newHostIsParticipant = await (0, exports.getRoomParticipantByRoomIdAndUserId)(room.id, newHostUserId, tx);
        const updatedRoom = await tx.room.update({
            where: { id: room.id },
            data: {
                hostId: newHostIsParticipant.userId,
            },
            select: getRoomSelect,
        });
        return updatedRoom;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.changeHost = changeHost;
const getRoomByPhotonId = async (photonRoomId, tx = db_1.default) => {
    const room = await tx.room.findFirst({
        where: { photonRoomId, status: client_1.RoomStatus.ACTIVE },
        select: { ...getRoomSelect, _count: { select: { players: true } } },
    });
    if (!room) {
        throw new error_1.HttpError(404, 'Active room with this Photon ID not found.');
    }
    return {
        id: room.id,
        hostId: room.hostId,
        gameId: room.gameId,
        photonRoomId: room.photonRoomId,
        maxPlayers: room.maxPlayers,
        players: room._count.players,
    };
};
exports.getRoomByPhotonId = getRoomByPhotonId;
const getRoomByHostId = async (hostId, tx = db_1.default) => {
    const room = await tx.room.findFirst({
        where: { hostId, status: client_1.RoomStatus.ACTIVE },
        select: { ...getRoomSelect, _count: { select: { players: true } } },
    });
    if (!room) {
        return null;
    }
    return {
        id: room.id,
        hostId: room.hostId,
        gameId: room.gameId,
        photonRoomId: room.photonRoomId,
        maxPlayers: room.maxPlayers,
        players: room._count.players,
    };
};
exports.getRoomByHostId = getRoomByHostId;
const getRoomParticipantByRoomIdAndUserId = async (roomId, userId, tx = db_1.default) => {
    try {
        const participant = await tx.participant.findUnique({
            where: { roomId_userId: { roomId, userId } },
            select: {
                id: true,
                roomId: true,
                userId: true,
            },
        });
        if (!participant) {
            throw new error_1.HttpError(404, 'Participant not found.');
        }
        return participant;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Participant');
    }
};
exports.getRoomParticipantByRoomIdAndUserId = getRoomParticipantByRoomIdAndUserId;
const validateAndGetEquipmentItems = async ({ userId, gameId, itemIds }, tx = db_1.default) => {
    if (!itemIds || itemIds.length === 0)
        return [];
    const userItems = await Promise.all(itemIds.map(async (itemId) => {
        const item = await (0, user_item_service_1.getUserItemById)(tx, itemId);
        return {
            userItemId: item.id,
            categoryId: item.categoryId,
            gameId: item.gameId,
            userId: item.userId,
            availableQuantity: item.availableQuantity,
        };
    }));
    for (const ui of userItems) {
        if (ui.userId !== userId) {
            throw new error_1.HttpError(400, 'One or more items do not belong to the user.');
        }
        if (ui.gameId !== gameId) {
            throw new error_1.HttpError(400, 'One or more items do not belong to the game.');
        }
        if (ui.availableQuantity <= 0) {
            throw new error_1.HttpError(400, 'One or more items have no available quantity.');
        }
    }
    // 1) Aynı istekte kategori tekrarını engelle
    const catSet = new Set();
    for (const ui of userItems) {
        const cat = ui.categoryId;
        if (catSet.has(cat)) {
            throw new error_1.HttpError(400, 'Multiple items from the same category are not allowed.');
        }
        catSet.add(cat);
    }
    return userItems;
};
async function listRoom(req) {
    try {
        (0, permission_service_1.ensurePermission)('room/QUERY');
        const { search, query, cursor, limit, sort } = req.query;
        logger_1.default.debug('photon.rooms.list.start', { query, cursor, limit, sort, search });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: [], // istersen item.name vb. ekleyebiliriz
        });
        const where = {
            ...baseWhere,
            status: client_1.RoomStatus.ACTIVE,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, room_config_1.ROOM_SORT_CFG, room_config_1.ROOM_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        // 1) sayfa verisini çek
        const page = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.room.findMany({
                ...args,
                include: { host: true, players: { include: { equipmentItems: true } } },
            }),
            sortCfg: room_config_1.ROOM_SORT_CFG,
            cursorDefaults: room_config_1.ROOM_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: room => ({
                id: room.id,
                hostId: room.hostId,
                gameId: room.gameId,
                photonRoomId: room.photonRoomId,
                maxPlayers: room.maxPlayers,
                players: room.players,
                createdAt: room.createdAt,
            }),
        });
        logger_1.default.info('photon.rooms.list.success.cursor', { count: page.data.length });
        return page;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
}
//# sourceMappingURL=room.service.js.map