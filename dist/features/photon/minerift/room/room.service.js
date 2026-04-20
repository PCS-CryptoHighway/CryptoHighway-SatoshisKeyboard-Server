"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mine = exports.submitScore = exports.startGame = exports.getRoomParticipantByPhotonRoomIdAndUserId = exports.getRoomByPhotonId = exports.changeHost = exports.cancelRoom = exports.leaveRoom = exports.joinRoom = exports.createRoom = void 0;
exports.listRoom = listRoom;
const db_1 = __importDefault(require("../../../../core/config/db"));
const error_1 = require("../../../../core/types/error");
const validate_1 = require("../../../../utils/validate");
const problems_1 = require("../../../../utils/problems");
const room_schema_1 = require("./room.schema");
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../../../core/config/logger"));
const filter_parser_1 = require("../../../../utils/filter-parser");
const deployment_by_1 = require("../../../../utils/deployment-by");
const cursor_helper_1 = require("../../../../utils/cursor-helper");
const room_config_1 = require("./room.config");
const user_item_service_1 = require("../../../user/item/user.item.service");
const library_1 = require("@prisma/client/runtime/library");
const memoryCore_service_1 = require("../../../memoryCore/memoryCore.service");
const leaderboard_queue_1 = require("../../../leaderboard/leaderboard.queue");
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
            const existingRoom = await tx.room.findFirst({
                where: {
                    hostId: data.hostId,
                    status: { notIn: [client_1.RoomStatus.CANCELLED, client_1.RoomStatus.FINISHED] },
                },
            });
            if (existingRoom) {
                throw new error_1.HttpError(409, 'Host already has an active room.');
            }
            const game = await tx.game.findUnique({
                where: { slug: 'minerift' },
                select: { id: true },
            });
            if (!game) {
                throw new error_1.HttpError(404, 'Game with slug: minerift is not found');
            }
            const room = await tx.room.create({
                data: {
                    hostId: data.hostId,
                    gameId: game.id,
                    photonRoomId: data.photonRoomId,
                },
                select: getRoomSelect,
            });
            await (0, exports.joinRoom)({
                photonRoomId: room.photonRoomId,
                userId: data.hostId,
                items: data.items,
                actorNumber: data.actorNumber,
            }, tx);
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
        const { photonRoomId, userId, items, actorNumber } = (0, validate_1.validate)(room_schema_1.joinRoomCommandSchema, cmd);
        const room = await tx.room.findUnique({
            where: { photonRoomId, status: client_1.RoomStatus.ACTIVE },
            select: {
                id: true,
                gameId: true,
                photonRoomId: true,
                maxPlayers: true,
                _count: { select: { players: true } },
            },
        });
        if (!room) {
            throw new error_1.HttpError(404, 'Room not found.');
        }
        if (room._count.players >= room.maxPlayers) {
            throw new error_1.HttpError(400, 'Room is full.');
        }
        const userItems = await validateAndGetEquipmentItems({ userId, gameId: room.gameId, itemIds: items }, tx);
        const participant = await tx.participant.create({
            data: {
                photonRoomId: room.photonRoomId,
                userId,
                actorNumber,
                equipmentItems: {
                    create: userItems.map(ui => ({
                        userItem: { connect: { id: ui.userItemId } },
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
        const room = await tx.room.findFirst({
            where: {
                photonRoomId,
                status: { in: [client_1.RoomStatus.ACTIVE, client_1.RoomStatus.RUNNING, client_1.RoomStatus.SCORED] },
            },
            select: {
                id: true,
                hostId: true,
                photonRoomId: true,
                status: true,
            },
        });
        if (!room) {
            throw new error_1.HttpError(404, 'Active, running or scored room not found.');
        }
        const participant = await tx.participant.findUnique({
            where: {
                photonRoomId_userId: { photonRoomId: room.photonRoomId, userId },
            },
            select: { id: true, status: true },
        });
        if (!participant) {
            throw new error_1.HttpError(404, 'Participant not found in this room.');
        }
        if (participant.status !== client_1.ParticipantStatus.ACTIVE) {
            return;
        }
        const isHostLeaving = room.hostId === userId;
        if (room.status === client_1.RoomStatus.ACTIVE) {
            await tx.participant.delete({
                where: { id: participant.id },
            });
            const remainingActiveCount = await tx.participant.count({
                where: {
                    photonRoomId: room.photonRoomId,
                    status: client_1.ParticipantStatus.ACTIVE,
                },
            });
            if (remainingActiveCount === 0) {
                await tx.room.update({
                    where: { id: room.id },
                    data: {
                        status: client_1.RoomStatus.CANCELLED,
                        cancelledAt: new Date(),
                    },
                });
                return;
            }
            if (isHostLeaving) {
                const nextHost = await tx.participant.findFirst({
                    where: {
                        photonRoomId: room.photonRoomId,
                        status: client_1.ParticipantStatus.ACTIVE,
                    },
                    orderBy: { actorNumber: 'asc' },
                    select: { userId: true },
                });
                if (nextHost) {
                    await tx.room.update({
                        where: { id: room.id },
                        data: { hostId: nextHost.userId },
                    });
                }
            }
            return;
        }
        let newParticipantStatus;
        if (room.status === client_1.RoomStatus.SCORED) {
            newParticipantStatus = client_1.ParticipantStatus.FINISHED;
        }
        else {
            newParticipantStatus = client_1.ParticipantStatus.LEFT;
        }
        const data = {
            status: newParticipantStatus,
            updatedAt: new Date(),
        };
        if (newParticipantStatus === client_1.ParticipantStatus.LEFT) {
            data.leftAt = new Date();
        }
        if (newParticipantStatus === client_1.ParticipantStatus.FINISHED) {
            data.finishedAt = new Date();
        }
        await tx.participant.update({ where: { id: participant.id }, data });
        const remainingActiveCount = await tx.participant.count({
            where: {
                photonRoomId: room.photonRoomId,
                status: client_1.ParticipantStatus.ACTIVE,
            },
        });
        if (remainingActiveCount === 0) {
            const newRoomStatus = room.status === client_1.RoomStatus.SCORED ? client_1.RoomStatus.FINISHED : client_1.RoomStatus.CANCELLED;
            const timestampField = newRoomStatus === client_1.RoomStatus.FINISHED ? 'finishedAt' : 'cancelledAt';
            await tx.room.update({
                where: { id: room.id },
                data: {
                    status: newRoomStatus,
                    [timestampField]: new Date(),
                },
            });
            return;
        }
        if (isHostLeaving) {
            const nextHost = await tx.participant.findFirst({
                where: {
                    photonRoomId: room.photonRoomId,
                    status: client_1.ParticipantStatus.ACTIVE,
                },
                orderBy: { actorNumber: 'asc' },
                select: { userId: true },
            });
            if (nextHost) {
                await tx.room.update({
                    where: { id: room.id },
                    data: { hostId: nextHost.userId },
                });
            }
        }
        return;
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
        const room = await tx.room.findUnique({
            where: { photonRoomId, status: client_1.RoomStatus.ACTIVE },
            select: { id: true, hostId: true },
        });
        if (!room) {
            throw new error_1.HttpError(404, 'Room not found.');
        }
        if (room.hostId !== userId) {
            throw new error_1.HttpError(403, 'Forbidden: Only the host can cancel the room.');
        }
        await tx.room.update({
            where: { id: room.id },
            data: { status: client_1.RoomStatus.CANCELLED, cancelledAt: new Date() },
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
        const room = await tx.room.findFirst({
            where: {
                photonRoomId,
                status: { in: [client_1.RoomStatus.ACTIVE, client_1.RoomStatus.RUNNING] },
            },
            select: { id: true, hostId: true, photonRoomId: true },
        });
        if (!room) {
            throw new error_1.HttpError(404, 'Active or running room not found.');
        }
        if (room.hostId === newHostUserId) {
            throw new error_1.HttpError(400, 'New host is already the host.');
        }
        const newHostIsParticipant = await tx.participant.findUnique({
            where: { photonRoomId_userId: { photonRoomId: room.photonRoomId, userId: newHostUserId } },
            select: { userId: true },
        });
        if (!newHostIsParticipant) {
            throw new error_1.HttpError(404, 'New host is not a participant in this room.');
        }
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
        where: {
            photonRoomId,
            status: { not: client_1.RoomStatus.CANCELLED },
        },
        select: {
            ...getRoomSelect,
            _count: { select: { players: true } },
            status: true,
            players: true,
        },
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
        players: room.players,
        status: room.status,
    };
};
exports.getRoomByPhotonId = getRoomByPhotonId;
const getRoomParticipantByPhotonRoomIdAndUserId = async (photonRoomId, userId, tx = db_1.default) => {
    try {
        const participant = await tx.participant.findUnique({
            where: { photonRoomId_userId: { photonRoomId, userId } },
            select: {
                id: true,
                photonRoomId: true,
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
exports.getRoomParticipantByPhotonRoomIdAndUserId = getRoomParticipantByPhotonRoomIdAndUserId;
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
        const { search, query, cursor, limit, sort } = req.query;
        logger_1.default.debug('photon.rooms.list.start', { query, cursor, limit, sort, search });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: [],
        });
        const where = {
            ...baseWhere,
        };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, room_config_1.ROOM_SORT_CFG, room_config_1.ROOM_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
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
                status: room.status,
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
const startGame = async (cmd, tx = db_1.default) => {
    try {
        const { photonRoomId, userId } = (0, validate_1.validate)(room_schema_1.startGameCommandSchema, cmd);
        const room = await tx.room.findUnique({
            where: { photonRoomId, status: client_1.RoomStatus.ACTIVE },
            select: { id: true, hostId: true, status: true },
        });
        if (!room) {
            throw new error_1.HttpError(404, 'Room not found.');
        }
        if (room.hostId !== userId || room.status !== client_1.RoomStatus.ACTIVE) {
            throw new error_1.HttpError(403, 'Forbidden: Only the host can start the game.');
        }
        const updatedRoom = await tx.room.update({
            where: { id: room.id },
            data: {
                status: client_1.RoomStatus.RUNNING,
                runningAt: new Date(),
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
exports.startGame = startGame;
const submitScore = async (cmd, tx = db_1.default) => {
    try {
        const { photonRoomId, userId, score, players } = (0, validate_1.validate)(room_schema_1.submitScoreCommandSchema, cmd);
        const room = await tx.room.findUnique({
            where: { photonRoomId, status: client_1.RoomStatus.RUNNING },
            select: { id: true, hostId: true, status: true, photonRoomId: true },
        });
        if (!room) {
            throw new error_1.HttpError(404, 'Room not found.');
        }
        if (room.hostId !== userId || room.status !== client_1.RoomStatus.RUNNING) {
            throw new error_1.HttpError(403, 'Forbidden: Only the host can submit the score.');
        }
        const participants = await tx.participant.findMany({
            where: {
                photonRoomId: room.photonRoomId,
                status: client_1.ParticipantStatus.ACTIVE,
            },
            select: { id: true, userId: true },
        });
        const participantByUserId = new Map(participants.map(p => [p.userId, p]));
        const rankedPlayers = players
            .slice()
            .sort((a, b) => b.personalScore - a.personalScore) // yüksek skor önce
            .map((p, index) => ({
            ...p,
            rankInRoom: index + 1,
        }));
        await Promise.all(rankedPlayers.map(rp => {
            const participant = participantByUserId.get(rp.userId);
            if (!participant)
                return; // odada olmayan / ACTIVE olmayan biri ise skip
            return tx.participant.update({
                where: { id: participant.id },
                data: {
                    personalScore: rp.personalScore,
                    rankInRoom: rp.rankInRoom,
                },
            });
        }));
        const scoredAt = new Date();
        const updatedRoom = await tx.room.update({
            where: { id: room.id },
            data: {
                scoredAt,
                status: client_1.RoomStatus.SCORED,
                score: score,
            },
            select: getRoomSelect,
        });
        const jobs = rankedPlayers
            .map(rp => {
            const participant = participantByUserId.get(rp.userId);
            if (!participant)
                return null;
            return {
                kind: 'MINERIFT',
                userId: rp.userId,
                roomId: room.id,
                scoreMs: score,
                scoredAt: scoredAt.toISOString(),
                rankInRoom: rp.rankInRoom,
                personalScore: rp.personalScore,
            };
        })
            .filter((j) => j !== null);
        await Promise.all(jobs.map(job => leaderboard_queue_1.leaderboardQueue.add('entry', job)));
        return updatedRoom;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.submitScore = submitScore;
/**
 * Processes a mine request from a participant.
 *
 * Formula: `finalUSD = BASE_USD[tier] × activePlayerCount × usdMultiplier × dimensionMultiplier`
 *
 * - `usdMultiplier`: Client-driven multiplier from Speed Master CPS boost and combo.
 * - `dimension`: 1 = normal, 2 = Dimension 2 (×2.0 bonus).
 *
 * Combo tracking is fully client-side; backend only validates participation and distributes rewards.
 */
const mine = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(room_schema_1.mineCommandSchema, cmd);
        await db_1.default.$transaction(async (tx) => {
            const room = await tx.room.findFirst({
                where: {
                    photonRoomId: parsed.photonRoomId,
                    status: { in: [client_1.RoomStatus.RUNNING, client_1.RoomStatus.SCORED] },
                    players: {
                        some: {
                            userId: parsed.userId,
                            status: client_1.ParticipantStatus.ACTIVE,
                        },
                    },
                },
                select: {
                    id: true,
                    hostId: true,
                    status: true,
                    players: {
                        where: { status: client_1.ParticipantStatus.ACTIVE },
                        select: { userId: true },
                    },
                },
            });
            if (!room) {
                throw new error_1.HttpError(404, 'Room not found.');
            }
            const activePlayerCount = room.players.length;
            if (activePlayerCount === 0) {
                throw new error_1.HttpError(400, 'NO_ACTIVE_PLAYERS');
            }
            const participant = await tx.participant.findUnique({
                where: {
                    photonRoomId_userId: {
                        photonRoomId: parsed.photonRoomId,
                        userId: parsed.userId,
                    },
                },
                select: {
                    id: true,
                    status: true,
                },
            });
            if (!participant || participant.status !== client_1.ParticipantStatus.ACTIVE) {
                throw new error_1.HttpError(400, 'PLAYER_NOT_ACTIVE_IN_ROOM');
            }
            const baseReward = room_config_1.TIER_BASE_REWARD_USD[parsed.tier];
            const dimensionMultiplier = parsed.dimension === 2 ? new library_1.Decimal(2) : new library_1.Decimal(1);
            const usdMultiplier = new library_1.Decimal(parsed.usdMultiplier);
            const rewardPerPlayer = baseReward
                .mul(activePlayerCount)
                .mul(usdMultiplier)
                .mul(dimensionMultiplier);
            await Promise.all(room.players.map(player => (0, memoryCore_service_1.depositFunds)(tx, {
                userId: player.userId,
                amount: rewardPerPlayer,
            })));
        });
        logger_1.default.info('photon.rooms.mine.success', {
            photonRoomId: parsed.photonRoomId,
            tier: parsed.tier,
            usdMultiplier: parsed.usdMultiplier,
            dimension: parsed.dimension,
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.mine = mine;
//# sourceMappingURL=room.service.js.map