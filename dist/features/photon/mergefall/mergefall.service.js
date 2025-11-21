"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.finishMergefall = exports.submitMergefallScore = exports.createMergefall = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const mergefall_schema_1 = require("./mergefall.schema");
const validate_1 = require("../../../utils/validate");
const problems_1 = require("../../../utils/problems");
const error_1 = require("../../../core/types/error");
const client_1 = require("@prisma/client");
const mergefall_config_1 = require("./mergefall.config");
const game_service_1 = require("../../game/game.service");
const wallet_service_1 = require("../../wallet/wallet.service");
const leaderboard_queue_1 = require("../../leaderboard/leaderboard.queue");
const createMergefall = async (cmd) => {
    try {
        const { userId } = (0, validate_1.validate)(mergefall_schema_1.createMergefallCommandSchema, cmd);
        const game = await (0, game_service_1.getGameBySlug)('mergefall');
        const result = await db_1.default.$transaction(async (tx) => {
            const existingMergefall = await tx.mergefall.findFirst({
                where: {
                    userId: userId,
                    status: client_1.MergefallStatus.ACTIVE,
                },
            });
            if (existingMergefall) {
                return existingMergefall;
            }
            const mergefall = await tx.mergefall.create({
                data: {
                    gameId: game.id,
                    userId: userId,
                },
            });
            return mergefall;
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Mergefall');
    }
};
exports.createMergefall = createMergefall;
const submitMergefallScore = async (cmd) => {
    try {
        const { mergefallId, userId, tier } = (0, validate_1.validate)(mergefall_schema_1.submitMergefallScoreCommandSchema, cmd);
        const result = await db_1.default.$transaction(async (tx) => {
            const mergefall = await tx.mergefall.findUnique({
                where: {
                    id: mergefallId,
                    status: client_1.MergefallStatus.ACTIVE,
                },
            });
            if (!mergefall)
                throw new error_1.HttpError(404, 'Mergefall not found');
            if (mergefall.userId !== userId)
                throw new error_1.HttpError(403, 'Forbidden: You are not the owner of this mergefall');
            const updated = await tx.mergefall.update({
                where: {
                    id: mergefall.id,
                },
                data: {
                    scoreSnapshot: {
                        increment: mergefall_config_1.MERGEFALL_TIER_SCORES[tier],
                    },
                },
            });
            return updated;
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Mergefall');
    }
};
exports.submitMergefallScore = submitMergefallScore;
const finishMergefall = async (cmd) => {
    try {
        const { mergefallId, userId } = (0, validate_1.validate)(mergefall_schema_1.finishMergefallCommandSchema, cmd);
        const result = await db_1.default.$transaction(async (tx) => {
            const mergefall = await tx.mergefall.findUnique({
                where: {
                    id: mergefallId,
                    status: client_1.MergefallStatus.ACTIVE,
                },
            });
            if (!mergefall)
                throw new error_1.HttpError(404, 'Mergefall not found');
            if (mergefall.userId !== userId)
                throw new error_1.HttpError(403, 'Forbidden: You are not the owner of this mergefall');
            const updated = await tx.mergefall.update({
                where: { id: mergefall.id },
                data: {
                    status: client_1.MergefallStatus.FINISHED,
                    finishedAt: new Date(),
                    score: mergefall.scoreSnapshot,
                },
            });
            await (0, wallet_service_1.depositFunds)(tx, {
                userId: userId,
                currency: client_1.GameCurrency.USD,
                amount: updated.score,
            });
            return updated;
        });
        await leaderboard_queue_1.leaderboardQueue.add('entry', {
            kind: 'MERGEFALL',
            userId: result.userId,
            runId: result.id,
            finishedAt: result.finishedAt.toISOString(),
            score: result.score,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Mergefall');
    }
};
exports.finishMergefall = finishMergefall;
//# sourceMappingURL=mergefall.service.js.map