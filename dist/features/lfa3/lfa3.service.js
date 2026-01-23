"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLfa3Stats = exports.submitLfa3Score = exports.claimLfa3 = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const wallet_service_1 = require("../wallet/wallet.service");
const lfa3_schema_1 = require("./lfa3.schema");
const lfa3_config_1 = require("./lfa3.config");
const leaderboard_queue_1 = require("../leaderboard/leaderboard.queue");
const time_1 = require("../../utils/time");
const logger_1 = __importDefault(require("../../core/config/logger"));
/**
 * Overload claim - combo sayısını USD'ye çevirip cüzdana ekler.
 */
const claimLfa3 = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa3_schema_1.lfa3ClaimCommandSchema, cmd);
        const { userId, combo } = parsed;
        // Combo'yu USD'ye çevir
        const usdAmount = (0, lfa3_config_1.comboToUsdNumber)(combo);
        logger_1.default.info('lfa3.claim.start', { userId, combo, usdAmount });
        await db_1.default.$transaction(async (tx) => {
            await (0, wallet_service_1.depositFunds)(tx, {
                userId: userId,
                amount: usdAmount,
                currency: 'USD',
            });
        });
        logger_1.default.info('lfa3.claim.success', { userId, combo, usdAmount });
        return { combo, usdAmount };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Lfa3');
    }
};
exports.claimLfa3 = claimLfa3;
/**
 * Overload submit - combo sayısını leaderboard'a kaydeder.
 * Artık mr yerine sadece combo kullanılıyor.
 */
const submitLfa3Score = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa3_schema_1.lfa3SubmitScoreCommandSchema, cmd);
        const { userId, combo } = parsed;
        const scoredAt = new Date();
        logger_1.default.info('lfa3.submit.start', { userId, combo });
        await db_1.default.lFAScoreEntry.create({
            data: {
                userId,
                score: combo, // combo değerini score olarak kaydet
                mr: combo, // legacy uyumluluk - combo değerini mr olarak da kaydet
                scoredAt,
            },
        });
        await leaderboard_queue_1.leaderboardQueue.add('entry', {
            kind: 'LFA',
            userId,
            score: combo,
            mr: combo,
            scoredAt: scoredAt.toISOString(),
        });
        logger_1.default.info('lfa3.submit.success', { userId, combo });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Lfa3');
    }
};
exports.submitLfa3Score = submitLfa3Score;
function resolveCurrentPeriod(type) {
    const now = new Date();
    const periods = (0, time_1.getPeriodStartsForDate)(now);
    const match = periods.find(p => p.periodType === type);
    return { periodStart: match ? match.periodStart : new Date(0) };
}
const getUserLfa3Stats = async (userId, periodType = 'DAILY') => {
    const { periodStart } = resolveCurrentPeriod(periodType);
    logger_1.default.debug('getUserLfa3Stats.start', { userId, periodType, periodStart });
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
        // Sıralama: en yüksek combo (bestScore olarak saklanıyor)
        const betterCount = await db_1.default.lfaLeaderboard.count({
            where: {
                periodType,
                periodStart,
                bestScore: { gt: bestEntry.bestScore },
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
                bestScore: { gt: lastEntry.score },
            },
        });
        lastRank = betterCountForLast + 1;
    }
    return {
        periodType,
        best: bestEntry
            ? {
                combo: bestEntry.bestScore.toString(), // artık combo olarak döndür
                rank: bestRank?.toString() ?? null,
            }
            : null,
        last: lastEntry
            ? {
                combo: lastEntry.score.toString(), // artık combo olarak döndür
                rank: lastRank?.toString() ?? null,
                isBest: bestEntry ? lastEntry.score === bestEntry.bestScore : true,
            }
            : null,
    };
};
exports.getUserLfa3Stats = getUserLfa3Stats;
//# sourceMappingURL=lfa3.service.js.map