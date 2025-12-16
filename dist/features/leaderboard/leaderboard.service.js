"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLeaderboardSummary = exports.getLeaderboard = void 0;
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const filter_parser_1 = require("../../utils/filter-parser");
const order_by_1 = require("../../utils/order-by");
const leaderboard_config_1 = require("./leaderboard.config");
const cursor_helper_1 = require("../../utils/cursor-helper");
const db_1 = __importDefault(require("../../core/config/db"));
const permission_service_1 = require("../../core/services/permission.service");
const time_1 = require("../../utils/time");
const wallet_service_1 = require("../wallet/wallet.service");
const getLeaderboard = async (title, req) => {
    try {
        switch (title) {
            case 'minerift':
                return getMineriftLeaderboard(req);
            case 'fightarena':
                return getFightArenaLeaderboard(req);
            case 'mergefall':
                return getMergefallLeaderboard(req);
            case 'market':
                return getMarketLeaderboard(req);
            case 'wallet':
                return getWalletLeaderboard(req);
            case 'lfa':
                return getLfaLeaderboard(req);
            default:
                throw new error_1.HttpError(400, 'Invalid leaderboard title');
        }
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
exports.getLeaderboard = getLeaderboard;
const getMineriftLeaderboard = async (req) => {
    try {
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('mineriftLeaderboard.get.start', { cursor, limit, query });
        const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
        const { periodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const whereFilters = isAdmin ? (0, filter_parser_1.buildWhere)({ query: periodQueryRest }) : {};
        const baseWhere = {
            periodType,
            periodStart,
            ...whereFilters,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(undefined, leaderboard_config_1.MINERIFT_LEADERBOARD_SORT_CFG, leaderboard_config_1.MINERIFT_LEADERBOARD_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.mineriftLeaderboard.findMany({
                ...args,
                include: { user: true },
            }),
            sortCfg: leaderboard_config_1.MINERIFT_LEADERBOARD_SORT_CFG,
            cursorDefaults: leaderboard_config_1.MINERIFT_LEADERBOARD_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            limit: take,
            mapRow: row => ({
                id: row.id,
                username: row.user.username,
                avatarUrl: row.user.avatarUrl ?? '',
                score: row.bestScoreMs.toString(),
            }),
        });
        logger_1.default.info('mineriftLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
const getFightArenaLeaderboard = async (req) => {
    try {
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('fightArenaLeaderboard.get.start', { cursor, limit, query });
        const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
        const { periodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const whereFilters = isAdmin ? (0, filter_parser_1.buildWhere)({ query: periodQueryRest }) : {};
        const baseWhere = {
            periodType,
            periodStart,
            ...whereFilters,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(undefined, leaderboard_config_1.FIGHT_ARENA_LEADERBOARD_SORT_CFG, leaderboard_config_1.FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.fightArenaLeaderboard.findMany({
                ...args,
                include: { user: true },
            }),
            sortCfg: leaderboard_config_1.FIGHT_ARENA_LEADERBOARD_SORT_CFG,
            cursorDefaults: leaderboard_config_1.FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            limit: take,
            mapRow: row => ({
                id: row.id,
                username: row.user.username,
                avatarUrl: row.user.avatarUrl ?? '',
                // winRate'i decimal olarak saklıyorsun; .toString UI'da formatlamak için yeterli
                score: row.winRate.toString(), // örn: "58.6723" → UI'da "%58.67" yaparsın
            }),
        });
        logger_1.default.info('fightArenaLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
const getMergefallLeaderboard = async (req) => {
    try {
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('mergefallLeaderboard.get.start', { cursor, limit, query });
        const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
        const { periodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const whereFilters = isAdmin ? (0, filter_parser_1.buildWhere)({ query: periodQueryRest }) : {};
        const baseWhere = {
            periodType,
            periodStart,
            ...whereFilters,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(undefined, leaderboard_config_1.MERGEFALL_LEADERBOARD_SORT_CFG, leaderboard_config_1.MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.mergefallLeaderboard.findMany({
                ...args,
                include: { user: true },
            }),
            sortCfg: leaderboard_config_1.MERGEFALL_LEADERBOARD_SORT_CFG,
            cursorDefaults: leaderboard_config_1.MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            limit: take,
            mapRow: row => ({
                id: row.id,
                username: row.user.username,
                avatarUrl: row.user.avatarUrl ?? '',
                score: row.bestScore.toString(), // Örn: "12840"
            }),
        });
        logger_1.default.info('mergefallLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
const getMarketLeaderboard = async (req) => {
    try {
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('marketLeaderboard.get.start', { cursor, limit, query });
        const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
        const { periodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const whereFilters = isAdmin ? (0, filter_parser_1.buildWhere)({ query: periodQueryRest }) : {};
        const baseWhere = {
            periodType,
            periodStart,
            ...whereFilters,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(undefined, leaderboard_config_1.MARKET_LEADERBOARD_SORT_CFG, leaderboard_config_1.MARKET_LEADERBOARD_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.marketLeaderboard.findMany({
                ...args,
                include: { user: true },
            }),
            sortCfg: leaderboard_config_1.MARKET_LEADERBOARD_SORT_CFG,
            cursorDefaults: leaderboard_config_1.MARKET_LEADERBOARD_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            limit: take,
            mapRow: row => ({
                id: row.id,
                username: row.user.username,
                avatarUrl: row.user.avatarUrl ?? '',
                // avgPnlPercent da Decimal, string döndürmek en güvenlisi
                score: row.avgPnlPercent.toString(), // UI'da "%123.45" formatı verebilirsin
            }),
        });
        logger_1.default.info('marketLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
const getWalletLeaderboard = async (req) => {
    try {
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('walletLeaderboard.get.start', { cursor, limit, query });
        const result = await (0, wallet_service_1.getUsdWalletLeaderboard)({ cursor, limit });
        logger_1.default.info('walletLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
const getLfaLeaderboard = async (req) => {
    try {
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('lfaLeaderboard.get.start', { cursor, limit, query });
        const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
        const { periodStart } = (0, time_1.resolveCurrentPeriod)(periodType);
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const whereFilters = isAdmin ? (0, filter_parser_1.buildWhere)({ query: periodQueryRest }) : {};
        const baseWhere = {
            periodType,
            periodStart,
            ...whereFilters,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(undefined, leaderboard_config_1.LFA_LEADERBOARD_SORT_CFG, leaderboard_config_1.LFA_LEADERBOARD_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.lfaLeaderboard.findMany({
                ...args,
                include: { user: true },
            }),
            sortCfg: leaderboard_config_1.LFA_LEADERBOARD_SORT_CFG,
            cursorDefaults: leaderboard_config_1.LFA_LEADERBOARD_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            limit: take,
            mapRow: row => ({
                id: row.id,
                username: row.user.username,
                avatarUrl: row.user.avatarUrl ?? '',
                score: row.bestScore.toString(),
            }),
        });
        logger_1.default.info('lfaLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
function extractPeriodFromQuery(queryParam) {
    const queries = Array.isArray(queryParam) ? queryParam : queryParam ? [queryParam] : [];
    let periodType = 'ALL_TIME';
    const periodQueryRest = [];
    for (const q of queries) {
        // "periodType==DAILY" yakalar
        if (q.startsWith('periodType==')) {
            const val = q.split('==')[1]?.toUpperCase();
            switch (val) {
                case 'DAILY':
                    periodType = 'DAILY';
                    break;
                case 'WEEKLY':
                    periodType = 'WEEKLY';
                    break;
                case 'MONTHLY':
                    periodType = 'MONTHLY';
                    break;
                case 'ALL_TIME':
                    periodType = 'ALL_TIME';
                    break;
                default:
                    periodType = 'ALL_TIME';
            }
            continue; // bu item periodType olduğu için normal filtreye eklenmiyor
        }
        // Diğer tüm query item'ları bu listeye dâhil
        periodQueryRest.push(q);
    }
    return { periodType, periodQueryRest };
}
/* ========== USER LEADERBOARD SUMMARY ========== */
const getUserLeaderboardSummary = async (title, userId) => {
    try {
        switch (title) {
            case 'lfa':
                return getLfaUserSummary(userId);
            case 'mergefall':
                return getMergefallUserSummary(userId);
            case 'minerift':
                return getMineriftUserSummary(userId);
            case 'fightarena':
                return getFightArenaUserSummary(userId);
            case 'market':
                return getMarketUserSummary(userId);
            default:
                throw new error_1.HttpError(400, 'Invalid leaderboard title');
        }
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
exports.getUserLeaderboardSummary = getUserLeaderboardSummary;
/* ---------------- LFA USER SUMMARY ---------------- */
async function getLfaUserSummary(userId) {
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
    // Kullanıcının geçmiş periyotlardaki kayıtlarını al (mevcut periyot hariç)
    const pastRecords = await db_1.default.lfaLeaderboard.findMany({
        where: {
            userId,
            periodType,
            periodStart: { lt: currentPeriodStart },
        },
        orderBy: { bestScore: 'desc' },
        take: 10, // En iyi 10 score'u al, sonra rank hesapla
    });
    if (pastRecords.length === 0) {
        return { periodType, bestRanks: [] };
    }
    // Her kayıt için rank hesapla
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
    // Rank'a göre sırala ve en iyi 3'ü al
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
/* ---------------- MERGEFALL USER SUMMARY ---------------- */
async function getMergefallUserSummary(userId) {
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
/* ---------------- MINERIFT USER SUMMARY ---------------- */
async function getMineriftUserSummary(userId) {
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
        orderBy: { bestScoreMs: 'asc' }, // Düşük ms daha iyi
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
/* ---------------- FIGHT ARENA USER SUMMARY ---------------- */
async function getFightArenaUserSummary(userId) {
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
/* ---------------- MARKET USER SUMMARY ---------------- */
async function getMarketUserSummary(userId) {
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
//# sourceMappingURL=leaderboard.service.js.map