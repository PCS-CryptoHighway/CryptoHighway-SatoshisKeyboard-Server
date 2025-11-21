"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelFightArena = exports.getFightArena = exports.listFightArenas = exports.completeFightArena = exports.runFightArena = exports.readyToStartParticipant = exports.quitFightArena = exports.joinFightArena = exports.createFightArena = void 0;
const error_1 = require("../../../core/types/error");
const validate_1 = require("../../../utils/validate");
const fight_arena_schema_1 = require("./fight-arena.schema");
const problems_1 = require("../../../utils/problems");
const db_1 = __importDefault(require("../../../core/config/db"));
const client_1 = require("@prisma/client");
const fight_arena_config_1 = require("./fight-arena.config");
const wallet_service_1 = require("../../wallet/wallet.service");
const filter_parser_1 = require("../../../utils/filter-parser");
const order_by_1 = require("../../../utils/order-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const fight_arena_config_2 = require("./fight-arena.config");
const game_service_1 = require("../../game/game.service");
const leaderboard_queue_1 = require("../../leaderboard/leaderboard.queue");
const createFightArena = async (cmd) => {
    try {
        const data = (0, validate_1.validate)(fight_arena_schema_1.createFightArenaCommandSchema, cmd);
        const newFightArena = await db_1.default.$transaction(async (tx) => {
            const existingArena = await tx.fightArena.findFirst({
                where: {
                    hostId: data.hostId,
                    status: {
                        notIn: [client_1.FightArenaStatus.CANCELLED, client_1.FightArenaStatus.COMPLETED],
                    },
                },
            });
            if (existingArena) {
                throw new error_1.HttpError(409, 'Host already has an active fight arena.');
            }
            const game = await (0, game_service_1.getGameBySlug)('fightarena');
            const fightArena = await tx.fightArena.create({
                data: {
                    symbol: data.symbol,
                    hostId: data.hostId,
                    gameId: game.id,
                },
            });
            const created = await tx.fightArenaParticipant.create({
                data: {
                    fightArenaId: fightArena.id,
                    userId: data.hostId,
                    actorNumber: data.actorNumber,
                },
            });
            return { ...fightArena, participants: [created] };
        });
        return newFightArena;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.createFightArena = createFightArena;
const joinFightArena = async (cmd) => {
    try {
        const { actorNumber, userId, fightArenaId } = (0, validate_1.validate)(fight_arena_schema_1.joinFightArenaCommandSchema, cmd);
        const result = await db_1.default.$transaction(async (tx) => {
            const fightArena = await tx.fightArena.findUnique({
                where: { id: fightArenaId, status: client_1.FightArenaStatus.ACTIVE },
                include: { _count: { select: { participants: true } } },
            });
            if (!fightArena)
                throw new error_1.HttpError(404, 'Fight arena not found.');
            if (fightArena._count.participants >= fightArena.slotCount)
                throw new error_1.HttpError(400, 'Fight arena is full.');
            const updated = await tx.fightArenaParticipant.create({
                data: { fightArenaId, userId, actorNumber },
            });
            return updated;
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArenaParticipant');
    }
};
exports.joinFightArena = joinFightArena;
const quitFightArena = async (cmd) => {
    try {
        const { userId, fightArenaId } = (0, validate_1.validate)(fight_arena_schema_1.quitFightArenaCommandSchema, cmd);
        const result = await db_1.default.$transaction(async (tx) => {
            const fightArena = await tx.fightArena.findUnique({
                where: {
                    id: fightArenaId,
                    status: { in: [client_1.FightArenaStatus.ACTIVE, client_1.FightArenaStatus.RUNNING] },
                },
                include: { participants: true },
            });
            if (!fightArena)
                throw new error_1.HttpError(404, 'Fight arena not found.');
            if (fightArena.status === client_1.FightArenaStatus.ACTIVE) {
                await tx.fightArenaParticipant.delete({
                    where: { fightArenaId_userId: { fightArenaId, userId } },
                });
                const remaining = fightArena.participants.filter(p => p.userId !== userId);
                if (remaining.length === 0) {
                    await tx.fightArena.update({
                        where: { id: fightArenaId },
                        data: { status: client_1.FightArenaStatus.CANCELLED, cancelledAt: new Date() },
                    });
                }
                else if (fightArena.hostId === userId) {
                    const newHost = remaining.reduce((min, p) => (p.actorNumber < min.actorNumber ? p : min));
                    await tx.fightArena.update({
                        where: { id: fightArenaId },
                        data: { hostId: newHost.userId },
                    });
                }
            }
            else if (fightArena.status === client_1.FightArenaStatus.RUNNING) {
                const participant = fightArena.participants.find(p => p.userId === userId);
                if (!participant) {
                    throw new error_1.HttpError(404, 'Participant not found in this fight arena.');
                }
                const updated = await tx.fightArenaParticipant.update({
                    where: { fightArenaId_userId: { fightArenaId, userId } },
                    data: { status: client_1.FightArenaParticipantStatus.QUIT },
                });
                const remainingNonQuit = await tx.fightArenaParticipant.findMany({
                    where: {
                        fightArenaId,
                        status: { not: client_1.FightArenaParticipantStatus.QUIT },
                    },
                });
                if (remainingNonQuit.length === 0) {
                    await tx.fightArena.update({
                        where: { id: fightArenaId },
                        data: { status: client_1.FightArenaStatus.CANCELLED, cancelledAt: new Date() },
                    });
                }
                else if (fightArena.hostId === userId) {
                    const newHost = remainingNonQuit.reduce((min, p) => p.actorNumber < min.actorNumber ? p : min);
                    await tx.fightArena.update({
                        where: { id: fightArenaId },
                        data: { hostId: newHost.userId },
                    });
                }
                await tx.fightArena.findUnique({
                    where: { id: fightArenaId },
                    include: { participants: true },
                });
                return updated;
            }
            else {
                throw new error_1.HttpError(400, 'Fight arena is not active or running.');
            }
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.quitFightArena = quitFightArena;
const readyToStartParticipant = async (cmd) => {
    try {
        const { userId, fightArenaId } = (0, validate_1.validate)(fight_arena_schema_1.readyToStartParticipantCommandSchema, cmd);
        const result = await db_1.default.$transaction(async (tx) => {
            const fightArena = await tx.fightArena.findUnique({
                where: { id: fightArenaId, status: client_1.FightArenaStatus.ACTIVE },
            });
            if (!fightArena) {
                throw new error_1.HttpError(404, 'Fight arena not found.');
            }
            const updated = await tx.fightArenaParticipant.update({
                where: { fightArenaId_userId: { fightArenaId, userId } },
                data: { status: client_1.FightArenaParticipantStatus.READY },
            });
            return updated;
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.readyToStartParticipant = readyToStartParticipant;
const runFightArena = async (cmd) => {
    try {
        const { fightArenaId, userId } = (0, validate_1.validate)(fight_arena_schema_1.runFightArenaCommandSchema, cmd);
        const result = await db_1.default.$transaction(async (tx) => {
            const fightArena = await tx.fightArena.findUnique({
                where: { id: fightArenaId, status: client_1.FightArenaStatus.ACTIVE },
                include: { participants: { where: { status: client_1.FightArenaParticipantStatus.READY } } },
            });
            if (!fightArena)
                throw new error_1.HttpError(404, 'Fight arena not found.');
            if (fightArena.hostId !== userId)
                throw new error_1.HttpError(403, 'Forbidden: Only the host can start the fight arena.');
            if (fightArena.participants.length !== fightArena.slotCount) {
                throw new error_1.HttpError(400, 'Not enough participants to start the fight arena.');
            }
            await tx.fightArena.update({
                where: { id: fightArenaId },
                data: { status: client_1.FightArenaStatus.RUNNING, startedAt: new Date() },
            });
            return fightArena;
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.runFightArena = runFightArena;
const completeFightArena = async (cmd) => {
    try {
        const { fightArenaId, winnerId, hostId } = (0, validate_1.validate)(fight_arena_schema_1.completeFightArenaCommandSchema, cmd);
        const { arena, participants } = await db_1.default.$transaction(async (tx) => {
            const fightArena = await tx.fightArena.findUnique({
                where: { id: fightArenaId, status: client_1.FightArenaStatus.RUNNING },
            });
            if (!fightArena)
                throw new error_1.HttpError(404, 'Fight arena not found.');
            if (fightArena.hostId !== hostId)
                throw new error_1.HttpError(403, 'Forbidden: Only the host can complete the fight arena.');
            await tx.fightArenaParticipant.updateMany({
                where: {
                    fightArenaId,
                    status: { in: [client_1.FightArenaParticipantStatus.READY, client_1.FightArenaParticipantStatus.QUIT] },
                },
                data: { status: client_1.FightArenaParticipantStatus.ELIMINATED },
            });
            await tx.fightArenaParticipant.update({
                where: { fightArenaId_userId: { fightArenaId, userId: winnerId } },
                data: { status: client_1.FightArenaParticipantStatus.WINNER },
            });
            const updatedArena = await tx.fightArena.update({
                where: { id: fightArenaId },
                data: { status: client_1.FightArenaStatus.COMPLETED, winnerId, completedAt: new Date() },
            });
            await (0, wallet_service_1.depositFunds)(tx, {
                userId: winnerId,
                currency: client_1.GameCurrency.USD,
                amount: fight_arena_config_1.FIGHT_ARENA_USD_REWARD,
            });
            const participants = await tx.fightArenaParticipant.findMany({
                where: {
                    fightArenaId,
                    status: {
                        in: [client_1.FightArenaParticipantStatus.WINNER, client_1.FightArenaParticipantStatus.ELIMINATED],
                    },
                },
                select: {
                    userId: true,
                    status: true,
                },
            });
            return { arena: updatedArena, participants };
        });
        await Promise.all(participants.map(p => leaderboard_queue_1.leaderboardQueue.add('entry', {
            kind: 'FIGHT_ARENA',
            userId: p.userId,
            arenaId: arena.id,
            finishedAt: arena.completedAt.toISOString(),
            didWin: p.status === client_1.FightArenaParticipantStatus.WINNER,
        })));
        return arena;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.completeFightArena = completeFightArena;
const listFightArenas = async (req) => {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['symbol'],
        });
        const where = {
            ...baseWhere,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, fight_arena_config_2.FIGHT_ARENA_SORT_CFG, fight_arena_config_2.FIGHT_ARENA_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.fightArena.findMany({ ...args }),
            where,
            orderByRaw,
            cursor,
            limit: take,
            sortCfg: fight_arena_config_2.FIGHT_ARENA_SORT_CFG,
            cursorDefaults: fight_arena_config_2.FIGHT_ARENA_CURSOR_DEFAULTS,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.listFightArenas = listFightArenas;
const getFightArena = async (id) => {
    try {
        const fightArena = await db_1.default.fightArena.findUnique({
            where: { id },
            include: { participants: true },
        });
        if (!fightArena)
            throw new error_1.HttpError(404, 'Fight arena not found.');
        return fightArena;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.getFightArena = getFightArena;
const cancelFightArena = async (cmd) => {
    try {
        const { fightArenaId, hostId } = (0, validate_1.validate)(fight_arena_schema_1.cancelFightArenaCommandSchema, cmd);
        const result = await db_1.default.$transaction(async (tx) => {
            const fightArena = await tx.fightArena.findUnique({
                where: {
                    id: fightArenaId,
                    status: client_1.FightArenaStatus.ACTIVE,
                },
            });
            if (!fightArena)
                throw new error_1.HttpError(404, 'Fight arena not found.');
            if (fightArena.hostId !== hostId)
                throw new error_1.HttpError(403, 'Forbidden: Only the host can cancel the fight arena.');
            await tx.fightArena.update({
                where: { id: fightArenaId },
                data: { status: client_1.FightArenaStatus.CANCELLED, cancelledAt: new Date() },
            });
            return fightArena;
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FightArena');
    }
};
exports.cancelFightArena = cancelFightArena;
//# sourceMappingURL=fight-arena.service.js.map