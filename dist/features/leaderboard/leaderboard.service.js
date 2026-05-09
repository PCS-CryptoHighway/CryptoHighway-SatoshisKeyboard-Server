"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLeaderboard = void 0;
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const filter_parser_1 = require("../../utils/filter-parser");
const deployment_by_1 = require("../../utils/deployment-by");
const leaderboard_config_1 = require("./leaderboard.config");
const cursor_helper_1 = require("../../utils/cursor-helper");
const db_1 = __importDefault(require("../../core/config/db"));
const permission_service_1 = require("../../core/services/permission.service");
const time_1 = require("../../utils/time");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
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
            case 'memoryCore':
                return getMemoryCoreLeaderboard(req);
            case 'lfa':
                return getLfaLeaderboard(req);
            // 2026-05-04 — Apple Guideline 2.1 + UI completeness: 4 yeni modül
            // (streak / dailychallenge / achievements / wallet) iOS dropdown'da
            // görünür. Backend infra (Prisma model + handler + queue + score logic)
            // post-launch eklenecek. Şimdilik boş leaderboard döndür (empty state
            // "No rankings yet" tetiklenir, 400 hatası YOK).
            case 'streak':
            case 'dailychallenge':
            case 'achievements':
            case 'wallet':
                return getEmptyLeaderboard(req);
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
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(undefined, leaderboard_config_1.MINERIFT_LEADERBOARD_SORT_CFG, leaderboard_config_1.MINERIFT_LEADERBOARD_CURSOR_DEFAULTS);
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
                name: row.user.name ?? null,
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
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(undefined, leaderboard_config_1.FIGHT_ARENA_LEADERBOARD_SORT_CFG, leaderboard_config_1.FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS);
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
                name: row.user.name ?? null,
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
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(undefined, leaderboard_config_1.MERGEFALL_LEADERBOARD_SORT_CFG, leaderboard_config_1.MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS);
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
                name: row.user.name ?? null,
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
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(undefined, leaderboard_config_1.MARKET_LEADERBOARD_SORT_CFG, leaderboard_config_1.MARKET_LEADERBOARD_CURSOR_DEFAULTS);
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
                name: row.user.name ?? null,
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
const getMemoryCoreLeaderboard = async (req) => {
    try {
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('memoryCoreLeaderboard.get.start', { cursor, limit, query });
        const result = await (0, memoryCore_service_1.getUsdMemoryCoreLeaderboard)({ cursor, limit });
        logger_1.default.info('memoryCoreLeaderboard.get.success', { count: result.data.length });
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
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(undefined, leaderboard_config_1.LFA_LEADERBOARD_SORT_CFG, leaderboard_config_1.LFA_LEADERBOARD_CURSOR_DEFAULTS);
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
                name: row.user.name ?? null,
                username: row.user.username,
                avatarUrl: row.user.avatarUrl ?? '',
                score: row.bestScore.toString(),
                mr: row.mr.toString(),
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
            continue;
        }
        periodQueryRest.push(q);
    }
    return { periodType, periodQueryRest };
}
// 2026-05-04 — Stub: backend infra eklenmemiş leaderboard'lar için boş
// response. Apple Guideline 2.1 — UI'da görünür modülün 400 dönmesi
// reject sebebi; boş liste OK (empty state "No rankings yet"). Prisma
// model + handler + queue eklendiğinde her case kendi gerçek service
// fonksiyonuna geçirilir.
const getEmptyLeaderboard = async (req) => {
    const limit = Math.max(1, Math.min(Number(req.query.limit ?? 20), 100));
    return {
        data: [],
        cursor: null,
        limit,
    };
};
//# sourceMappingURL=leaderboard.service.js.map