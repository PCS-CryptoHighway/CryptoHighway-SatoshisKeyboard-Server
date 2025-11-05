"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.finishMatchAndSubmitScore = exports.createMatch = void 0;
const error_1 = require("../../../core/types/error");
const db_1 = __importDefault(require("../../../core/config/db"));
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const match_schema_1 = require("./match.schema");
const client_1 = require("@prisma/client");
const wallet_service_1 = require("../../wallet/wallet.service");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const createMatch = async (cmd) => {
    try {
        const data = (0, validate_1.validate)(match_schema_1.createMatchCommandSchema, cmd);
        logger_1.default.debug('createMatch.start', { data });
        const result = await db_1.default.$transaction(async (tx) => {
            const match = await tx.match.create({
                data: {
                    roomId: data.roomId,
                },
                select: {
                    id: true,
                    roomId: true,
                    status: true,
                    createdAt: true,
                },
            });
            const room = await tx.room.update({
                where: { id: data.roomId },
                data: {
                    status: client_1.RoomStatus.RUNNING,
                },
            });
            if (data.hostId !== room.hostId) {
                throw new error_1.HttpError(403, 'You are not the host of this room.');
            }
            return match;
        });
        logger_1.default.info('createMatch.end', { result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.createMatch = createMatch;
const finishMatchAndSubmitScore = async (cmd) => {
    try {
        const data = (0, validate_1.validate)(match_schema_1.finishMatchAndSubmitScoreCommandSchema, cmd);
        logger_1.default.debug('finishMatchAndSubmitScore.start', { data });
        const result = await db_1.default.$transaction(async (tx) => {
            const match = await tx.match.update({
                where: { id: data.matchId },
                data: {
                    score: data.score,
                    status: client_1.MatchStatus.FINISHED,
                    finishedAt: new Date(),
                    reward: data.reward,
                },
                select: {
                    id: true,
                    roomId: true,
                    status: true,
                    createdAt: true,
                    finishedAt: true,
                    score: true,
                    reward: true,
                    room: {
                        select: {
                            players: {
                                select: {
                                    userId: true,
                                },
                            },
                        },
                    },
                },
            });
            const room = await tx.room.update({
                where: { id: match.roomId },
                data: {
                    status: client_1.RoomStatus.FINISHED,
                },
            });
            if (data.hostId !== room.hostId) {
                throw new error_1.HttpError(403, 'You are not the host of this room.');
            }
            for (const player of match.room.players) {
                await (0, wallet_service_1.depositFunds)(tx, {
                    userId: player.userId,
                    currency: client_1.GameCurrency.USD,
                    amount: match.reward,
                });
            }
            return match;
        });
        logger_1.default.info('finishMatchAndSubmitScore.end', { result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Match');
    }
};
exports.finishMatchAndSubmitScore = finishMatchAndSubmitScore;
//# sourceMappingURL=match.service.js.map