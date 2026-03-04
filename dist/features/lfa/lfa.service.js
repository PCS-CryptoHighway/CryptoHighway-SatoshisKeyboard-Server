"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLfaStats = exports.submitLfaScore = exports.claimLfa = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const wallet_service_1 = require("../wallet/wallet.service");
const lfa_schema_1 = require("./lfa.schema");
const leaderboard_queue_1 = require("../leaderboard/leaderboard.queue");
const time_1 = require("../../utils/time");
const logger_1 = __importDefault(require("../../core/config/logger"));
const item_blueprint_1 = require("../items/item.blueprint");
const claimLfa = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa_schema_1.lfaClaimCommandSchema, cmd);
        const { userId, combo } = parsed;
        await db_1.default.$transaction(async (tx) => {
            // 1. Check if ULTIMATE_MASTER is equipped for LFA
            const equippedUltimate = await tx.userItemEquipment.findFirst({
                where: {
                    userId,
                    gameSlug: 'lfa', // LFA game slug
                    userItem: {
                        item: { itemCode: 'ULTIMATE_MASTER' }
                    }
                },
                include: {
                    userItem: true
                }
            });
            let finalAmount = combo;
            if (equippedUltimate) {
                // 2. Calculate multiplier based on level
                const stats = (0, item_blueprint_1.calculateItemStats)('ULTIMATE_MASTER', equippedUltimate.userItem.level);
                if (stats && stats.usdMultiplier) {
                    finalAmount = combo * stats.usdMultiplier;
                    logger_1.default.info(`LFA Claim: Multiplier applied. Original: ${combo}, Multiplier: ${stats.usdMultiplier}, Final: ${finalAmount}`);
                }
            }
            // 3. Deposit final calculated amount
            await (0, wallet_service_1.depositFunds)(tx, {
                userId: userId,
                amount: finalAmount,
            });
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Lfa');
    }
};
exports.claimLfa = claimLfa;
const submitLfaScore = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa_schema_1.lfaSubmitScoreCommandSchema, cmd);
        const { userId, score, mr } = parsed;
        const scoredAt = new Date();
        await db_1.default.lFAScoreEntry.create({
            data: {
                userId,
                score,
                mr,
                scoredAt,
            },
        });
        await leaderboard_queue_1.leaderboardQueue.add('entry', {
            kind: 'LFA',
            userId,
            score,
            mr,
            scoredAt: scoredAt.toISOString(),
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Lfa');
    }
};
exports.submitLfaScore = submitLfaScore;
function resolveCurrentPeriod(type) {
    const now = new Date();
    const periods = (0, time_1.getPeriodStartsForDate)(now);
    const match = periods.find(p => p.periodType === type);
    return { periodStart: match ? match.periodStart : new Date(0) };
}
const getUserLfaStats = async (userId, periodType = 'DAILY') => {
    const { periodStart } = resolveCurrentPeriod(periodType);
    logger_1.default.debug('getUserLfaStats.start', { userId, periodType, periodStart });
    const bestEntry = await db_1.default.lfaLeaderboard.findUnique({
        where: {
            userId_periodType_periodStart: {
                userId,
                periodType,
                periodStart,
            },
        },
    });
    let bestRank = null;
    if (bestEntry) {
        const betterCount = await db_1.default.lfaLeaderboard.count({
            where: {
                periodType,
                periodStart,
                OR: [
                    { bestScore: { gt: bestEntry.bestScore } },
                    { bestScore: bestEntry.bestScore, mr: { gt: bestEntry.mr } },
                ],
            },
        });
        bestRank = betterCount + 1;
    }
    const lastEntry = await db_1.default.lFAScoreEntry.findFirst({
        where: {
            userId,
            scoredAt: { gte: periodStart },
        },
        orderBy: { scoredAt: 'desc' },
    });
    let lastRank = null;
    if (lastEntry) {
        const betterCountForLast = await db_1.default.lfaLeaderboard.count({
            where: {
                periodType,
                periodStart,
                OR: [
                    { bestScore: { gt: lastEntry.score } },
                    { bestScore: lastEntry.score, mr: { gt: lastEntry.mr } },
                ],
            },
        });
        lastRank = betterCountForLast + 1;
    }
    return {
        periodType,
        best: bestEntry
            ? {
                score: bestEntry.bestScore.toString(),
                mr: bestEntry.mr.toString(),
                rank: bestRank?.toString() ?? null,
            }
            : null,
        last: lastEntry
            ? {
                score: lastEntry.score.toString(),
                mr: lastEntry.mr.toString(),
                rank: lastRank?.toString() ?? null,
                isBest: bestEntry
                    ? lastEntry.score === bestEntry.bestScore && lastEntry.mr === bestEntry.mr
                    : true,
            }
            : null,
    };
};
exports.getUserLfaStats = getUserLfaStats;
//# sourceMappingURL=lfa.service.js.map