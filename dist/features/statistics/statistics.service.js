"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLeaderboardStatistics = void 0;
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const db_1 = __importDefault(require("../../core/config/db"));
const time_1 = require("../../utils/time");
const getUserLeaderboardStatistics = async (title, userId) => {
    try {
        switch (title) {
            case 'lfa':
                return getLfaUserStatistics(userId);
            case 'mergefall':
                return getMergefallUserStatistics(userId);
            case 'minerift':
                return getMineriftUserStatistics(userId);
            case 'fightarena':
                return getFightArenaUserStatistics(userId);
            case 'market':
                return getMarketUserStatistics(userId);
            default:
                throw new error_1.HttpError(400, 'Invalid leaderboard title');
        }
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Statistics');
    }
};
exports.getUserLeaderboardStatistics = getUserLeaderboardStatistics;
/* ---------------- LFA STATISTICS ---------------- */
async function getLfaUserStatistics(userId) {
    const [daily, weekly, monthly, allTime] = await Promise.all([
        getLfaPastBestRanks(userId, 'DAILY'),
        getLfaPastBestRanks(userId, 'WEEKLY'),
        getLfaPastBestRanks(userId, 'MONTHLY'),
        getLfaAllTimeRankInfo(userId),
    ]);
    return { daily, weekly, monthly, allTime };
}
async function getLfaPastBestRanks(userId, periodType) {
    const { periodStart: currentPeriodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
    const pastRecords = await db_1.default.lfaLeaderboard.findMany({
        where: {
            userId,
            periodType,
            periodStart: { lt: currentPeriodStart },
        },
        orderBy: { bestScore: 'desc' },
        take: 10,
    });
    if (pastRecords.length === 0) {
        return { periodType, bestRanks: [] };
    }
    const ranksWithData = await Promise.all(pastRecords.map(async (record) => {
        const betterCount = await db_1.default.lfaLeaderboard.count({
            where: {
                periodType,
                periodStart: record.periodStart,
                OR: [
                    { bestScore: { gt: record.bestScore } },
                    {
                        bestScore: record.bestScore,
                        bestScoredAt: { lt: record.bestScoredAt ?? new Date() },
                    },
                ],
            },
        });
        return {
            periodStart: record.periodStart.toISOString(),
            rank: betterCount + 1,
            score: record.bestScore.toString(),
        };
    }));
    const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);
    return { periodType, bestRanks };
}
async function getLfaAllTimeRankInfo(userId) {
    const { periodStart } = (0, time_1.resolveCurrentPeriod)('ALL_TIME');
    const userRecord = await db_1.default.lfaLeaderboard.findUnique({
        where: {
            userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
        },
    });
    if (!userRecord) {
        return { periodType: 'ALL_TIME', rank: null, score: null };
    }
    const betterCount = await db_1.default.lfaLeaderboard.count({
        where: {
            periodType: 'ALL_TIME',
            periodStart,
            OR: [
                { bestScore: { gt: userRecord.bestScore } },
                {
                    bestScore: userRecord.bestScore,
                    bestScoredAt: { lt: userRecord.bestScoredAt ?? new Date() },
                },
            ],
        },
    });
    return {
        periodType: 'ALL_TIME',
        rank: betterCount + 1,
        score: userRecord.bestScore.toString(),
    };
}
/* ---------------- MERGEFALL STATISTICS ---------------- */
async function getMergefallUserStatistics(userId) {
    const [daily, weekly, monthly, allTime] = await Promise.all([
        getMergefallPastBestRanks(userId, 'DAILY'),
        getMergefallPastBestRanks(userId, 'WEEKLY'),
        getMergefallPastBestRanks(userId, 'MONTHLY'),
        getMergefallAllTimeRankInfo(userId),
    ]);
    return { daily, weekly, monthly, allTime };
}
async function getMergefallPastBestRanks(userId, periodType) {
    const { periodStart: currentPeriodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
    const pastRecords = await db_1.default.mergefallLeaderboard.findMany({
        where: {
            userId,
            periodType,
            periodStart: { lt: currentPeriodStart },
        },
        orderBy: { bestScore: 'desc' },
        take: 10,
    });
    if (pastRecords.length === 0) {
        return { periodType, bestRanks: [] };
    }
    const ranksWithData = await Promise.all(pastRecords.map(async (record) => {
        const betterCount = await db_1.default.mergefallLeaderboard.count({
            where: {
                periodType,
                periodStart: record.periodStart,
                OR: [
                    { bestScore: { gt: record.bestScore } },
                    {
                        bestScore: record.bestScore,
                        bestFinishedAt: { lt: record.bestFinishedAt ?? new Date() },
                    },
                ],
            },
        });
        return {
            periodStart: record.periodStart.toISOString(),
            rank: betterCount + 1,
            score: record.bestScore.toString(),
        };
    }));
    const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);
    return { periodType, bestRanks };
}
async function getMergefallAllTimeRankInfo(userId) {
    const { periodStart } = (0, time_1.resolveCurrentPeriod)('ALL_TIME');
    const userRecord = await db_1.default.mergefallLeaderboard.findUnique({
        where: {
            userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
        },
    });
    if (!userRecord) {
        return { periodType: 'ALL_TIME', rank: null, score: null };
    }
    const betterCount = await db_1.default.mergefallLeaderboard.count({
        where: {
            periodType: 'ALL_TIME',
            periodStart,
            OR: [
                { bestScore: { gt: userRecord.bestScore } },
                {
                    bestScore: userRecord.bestScore,
                    bestFinishedAt: { lt: userRecord.bestFinishedAt ?? new Date() },
                },
            ],
        },
    });
    return {
        periodType: 'ALL_TIME',
        rank: betterCount + 1,
        score: userRecord.bestScore.toString(),
    };
}
/* ---------------- MINERIFT STATISTICS ---------------- */
async function getMineriftUserStatistics(userId) {
    const [daily, weekly, monthly, allTime] = await Promise.all([
        getMineriftPastBestRanks(userId, 'DAILY'),
        getMineriftPastBestRanks(userId, 'WEEKLY'),
        getMineriftPastBestRanks(userId, 'MONTHLY'),
        getMineriftAllTimeRankInfo(userId),
    ]);
    return { daily, weekly, monthly, allTime };
}
async function getMineriftPastBestRanks(userId, periodType) {
    const { periodStart: currentPeriodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
    // Minerift'te düşük skor daha iyi (ms cinsinden süre)
    const pastRecords = await db_1.default.mineriftLeaderboard.findMany({
        where: {
            userId,
            periodType,
            periodStart: { lt: currentPeriodStart },
        },
        orderBy: { bestScoreMs: 'asc' },
        take: 10,
    });
    if (pastRecords.length === 0) {
        return { periodType, bestRanks: [] };
    }
    const ranksWithData = await Promise.all(pastRecords.map(async (record) => {
        const betterCount = await db_1.default.mineriftLeaderboard.count({
            where: {
                periodType,
                periodStart: record.periodStart,
                OR: [
                    { bestScoreMs: { lt: record.bestScoreMs } },
                    {
                        bestScoreMs: record.bestScoreMs,
                        bestScoredAt: { lt: record.bestScoredAt },
                    },
                ],
            },
        });
        return {
            periodStart: record.periodStart.toISOString(),
            rank: betterCount + 1,
            score: record.bestScoreMs.toString(),
        };
    }));
    const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);
    return { periodType, bestRanks };
}
async function getMineriftAllTimeRankInfo(userId) {
    const { periodStart } = (0, time_1.resolveCurrentPeriod)('ALL_TIME');
    const userRecord = await db_1.default.mineriftLeaderboard.findUnique({
        where: {
            userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
        },
    });
    if (!userRecord) {
        return { periodType: 'ALL_TIME', rank: null, score: null };
    }
    const betterCount = await db_1.default.mineriftLeaderboard.count({
        where: {
            periodType: 'ALL_TIME',
            periodStart,
            OR: [
                { bestScoreMs: { lt: userRecord.bestScoreMs } },
                {
                    bestScoreMs: userRecord.bestScoreMs,
                    bestScoredAt: { lt: userRecord.bestScoredAt },
                },
            ],
        },
    });
    return {
        periodType: 'ALL_TIME',
        rank: betterCount + 1,
        score: userRecord.bestScoreMs.toString(),
    };
}
/* ---------------- FIGHT ARENA STATISTICS ---------------- */
async function getFightArenaUserStatistics(userId) {
    const [daily, weekly, monthly, allTime] = await Promise.all([
        getFightArenaPastBestRanks(userId, 'DAILY'),
        getFightArenaPastBestRanks(userId, 'WEEKLY'),
        getFightArenaPastBestRanks(userId, 'MONTHLY'),
        getFightArenaAllTimeRankInfo(userId),
    ]);
    return { daily, weekly, monthly, allTime };
}
async function getFightArenaPastBestRanks(userId, periodType) {
    const { periodStart: currentPeriodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
    const pastRecords = await db_1.default.fightArenaLeaderboard.findMany({
        where: {
            userId,
            periodType,
            periodStart: { lt: currentPeriodStart },
        },
        orderBy: [{ winRate: 'desc' }, { matches: 'desc' }],
        take: 10,
    });
    if (pastRecords.length === 0) {
        return { periodType, bestRanks: [] };
    }
    const ranksWithData = await Promise.all(pastRecords.map(async (record) => {
        const betterCount = await db_1.default.fightArenaLeaderboard.count({
            where: {
                periodType,
                periodStart: record.periodStart,
                OR: [
                    { winRate: { gt: record.winRate } },
                    {
                        winRate: record.winRate,
                        matches: { gt: record.matches },
                    },
                    {
                        winRate: record.winRate,
                        matches: record.matches,
                        lastMatchAt: { lt: record.lastMatchAt ?? new Date() },
                    },
                ],
            },
        });
        return {
            periodStart: record.periodStart.toISOString(),
            rank: betterCount + 1,
            score: record.winRate.toString(),
        };
    }));
    const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);
    return { periodType, bestRanks };
}
async function getFightArenaAllTimeRankInfo(userId) {
    const { periodStart } = (0, time_1.resolveCurrentPeriod)('ALL_TIME');
    const userRecord = await db_1.default.fightArenaLeaderboard.findUnique({
        where: {
            userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
        },
    });
    if (!userRecord) {
        return { periodType: 'ALL_TIME', rank: null, score: null };
    }
    const betterCount = await db_1.default.fightArenaLeaderboard.count({
        where: {
            periodType: 'ALL_TIME',
            periodStart,
            OR: [
                { winRate: { gt: userRecord.winRate } },
                {
                    winRate: userRecord.winRate,
                    matches: { gt: userRecord.matches },
                },
                {
                    winRate: userRecord.winRate,
                    matches: userRecord.matches,
                    lastMatchAt: { lt: userRecord.lastMatchAt ?? new Date() },
                },
            ],
        },
    });
    return {
        periodType: 'ALL_TIME',
        rank: betterCount + 1,
        score: userRecord.winRate.toString(),
    };
}
/* ---------------- MARKET STATISTICS ---------------- */
async function getMarketUserStatistics(userId) {
    const [daily, weekly, monthly, allTime] = await Promise.all([
        getMarketPastBestRanks(userId, 'DAILY'),
        getMarketPastBestRanks(userId, 'WEEKLY'),
        getMarketPastBestRanks(userId, 'MONTHLY'),
        getMarketAllTimeRankInfo(userId),
    ]);
    return { daily, weekly, monthly, allTime };
}
async function getMarketPastBestRanks(userId, periodType) {
    const { periodStart: currentPeriodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
    const pastRecords = await db_1.default.marketLeaderboard.findMany({
        where: {
            userId,
            periodType,
            periodStart: { lt: currentPeriodStart },
        },
        orderBy: [{ avgPnlPercent: 'desc' }, { positionsCount: 'desc' }],
        take: 10,
    });
    if (pastRecords.length === 0) {
        return { periodType, bestRanks: [] };
    }
    const ranksWithData = await Promise.all(pastRecords.map(async (record) => {
        const betterCount = await db_1.default.marketLeaderboard.count({
            where: {
                periodType,
                periodStart: record.periodStart,
                OR: [
                    { avgPnlPercent: { gt: record.avgPnlPercent } },
                    {
                        avgPnlPercent: record.avgPnlPercent,
                        positionsCount: { gt: record.positionsCount },
                    },
                    {
                        avgPnlPercent: record.avgPnlPercent,
                        positionsCount: record.positionsCount,
                        lastPositionClosedAt: { lt: record.lastPositionClosedAt ?? new Date() },
                    },
                ],
            },
        });
        return {
            periodStart: record.periodStart.toISOString(),
            rank: betterCount + 1,
            score: record.avgPnlPercent.toString(),
        };
    }));
    const bestRanks = ranksWithData.sort((a, b) => a.rank - b.rank).slice(0, 3);
    return { periodType, bestRanks };
}
async function getMarketAllTimeRankInfo(userId) {
    const { periodStart } = (0, time_1.resolveCurrentPeriod)('ALL_TIME');
    const userRecord = await db_1.default.marketLeaderboard.findUnique({
        where: {
            userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart },
        },
    });
    if (!userRecord) {
        return { periodType: 'ALL_TIME', rank: null, score: null };
    }
    const betterCount = await db_1.default.marketLeaderboard.count({
        where: {
            periodType: 'ALL_TIME',
            periodStart,
            OR: [
                { avgPnlPercent: { gt: userRecord.avgPnlPercent } },
                {
                    avgPnlPercent: userRecord.avgPnlPercent,
                    positionsCount: { gt: userRecord.positionsCount },
                },
                {
                    avgPnlPercent: userRecord.avgPnlPercent,
                    positionsCount: userRecord.positionsCount,
                    lastPositionClosedAt: { lt: userRecord.lastPositionClosedAt ?? new Date() },
                },
            ],
        },
    });
    return {
        periodType: 'ALL_TIME',
        rank: betterCount + 1,
        score: userRecord.avgPnlPercent.toString(),
    };
}
//# sourceMappingURL=statistics.service.js.map