"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listLeaderboardScore = exports.applyLeaderboardScore = void 0;
const client_1 = require("@prisma/client");
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const time_1 = require("../../../utils/time");
const validate_1 = require("../../../utils/validate");
const leaderboard_score_schema_1 = require("./leaderboard.score.schema");
const db_1 = __importDefault(require("../../../core/config/db"));
const leaderboard_config_service_1 = require("../config/leaderboard.config.service");
const library_1 = require("@prisma/client/runtime/library");
const order_by_1 = require("../../../utils/order-by");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const cursor_helper_1 = require("../../../utils/cursor-helper");
const leaderboard_score_config_1 = require("./leaderboard.score.config");
const filter_parser_1 = require("../../../utils/filter-parser");
const applyLeaderboardScore = async (data) => {
    try {
        const payload = (0, validate_1.validate)(leaderboard_score_schema_1.applyLeaderboardScorePayloadSchema, data);
        const { userId, businessTimestamp, details } = payload;
        const periodDateTime = new Date(businessTimestamp);
        const periods = getPeriods(periodDateTime);
        await db_1.default.$transaction(async (tx) => {
            const config = await findConfig(details, tx);
            for (const entry of periods) {
                const { period, ts } = entry;
                const current = await tx.leaderboardScore.findUnique({
                    where: {
                        userId_leaderboardId_period_periodTimestamp: {
                            userId,
                            leaderboardId: config.id,
                            period,
                            periodTimestamp: ts,
                        },
                    },
                });
                if (current) {
                    const updatedData = prepareUpdateData(current, details, config.strategy);
                    if (updatedData) {
                        await tx.leaderboardScore.update({
                            where: { id: current.id },
                            data: updatedData,
                        });
                    }
                }
                else {
                    const initialData = prepareInitialScoreData(details, config.strategy);
                    await tx.leaderboardScore.create({
                        data: {
                            userId,
                            leaderboardId: config.id,
                            period,
                            periodTimestamp: ts,
                            ...initialData,
                        },
                    });
                }
            }
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardScore');
    }
};
exports.applyLeaderboardScore = applyLeaderboardScore;
const getPeriods = (periodDateTime) => [
    {
        period: client_1.LeaderboardPeriod.DAILY,
        ts: (0, time_1.getStartsOfDay)(periodDateTime),
    },
    {
        period: client_1.LeaderboardPeriod.WEEKLY,
        ts: (0, time_1.getStartsOfWeek)(periodDateTime),
    },
    {
        period: client_1.LeaderboardPeriod.MONTHLY,
        ts: (0, time_1.getStartsOfMonth)(periodDateTime),
    },
    {
        period: client_1.LeaderboardPeriod.ALL_TIME,
        ts: (0, time_1.getStartsOfAllTime)(),
    },
];
const findConfig = async (payload, tx) => {
    if (payload.kind === 'GAME_SCORE' || payload.kind === 'GAME_MATCH') {
        return await (0, leaderboard_config_service_1.findByGameId)(payload.gameId, tx);
    }
    if (payload.kind === 'POSITION_PNL') {
        return await (0, leaderboard_config_service_1.findByPositionMode)(payload.positionMode, tx);
    }
    throw new error_1.HttpError(400, 'Game ID veya position mode gereklidir');
};
const prepareUpdateData = (current, details, strategy) => {
    let updateData = {};
    if (strategy === 'BEST') {
        const newScore = new library_1.Decimal(details.kind === 'GAME_SCORE' ? details.score : 0);
        updateData = {
            score: newScore.gt(current.score) ? newScore : current.score,
        };
    }
    else if (strategy === 'AVG') {
        const { numerator, denominator } = getAvgValue(details);
        const totalNumerator = (current.avg_numerator ?? new library_1.Decimal(0)).add(numerator);
        const totalDenominator = (current.avg_denominator ?? new library_1.Decimal(0)).add(denominator);
        const finalScore = totalDenominator.equals(0)
            ? new library_1.Decimal(0)
            : totalNumerator.div(totalDenominator).times(100);
        updateData = {
            score: finalScore,
            avg_numerator: totalNumerator,
            avg_denominator: totalDenominator,
        };
    }
    return updateData;
};
const getAvgValue = (payload) => {
    if (payload.kind === 'POSITION_PNL') {
        return {
            numerator: new library_1.Decimal(payload.pnl ?? 0),
            denominator: new library_1.Decimal(payload.margin ?? 0),
        };
    }
    if (payload.kind === 'GAME_MATCH') {
        return {
            numerator: new library_1.Decimal(payload.didWin ? 1 : 0),
            denominator: new library_1.Decimal(1),
        };
    }
    throw new error_1.HttpError(400, 'Invalid AVG data source');
};
const prepareInitialScoreData = (details, strategy) => {
    let score = new library_1.Decimal(0);
    let avg_numerator = undefined;
    let avg_denominator = undefined;
    if (strategy === 'BEST') {
        if (details.kind === 'GAME_SCORE') {
            score = new library_1.Decimal(details.score);
        }
    }
    else if (strategy === 'AVG') {
        const { numerator, denominator } = getAvgValue(details);
        score = denominator.equals(0) ? new library_1.Decimal(0) : numerator.div(denominator).times(100);
        avg_numerator = numerator;
        avg_denominator = denominator;
    }
    return {
        score,
        avg_numerator,
        avg_denominator,
    };
};
const listLeaderboardScore = async (req) => {
    const { cursor, limit, sort, query } = req.query;
    try {
        logger_1.default.debug('leaderboardScore.list.start', { cursor, limit, sort, query });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            query,
        });
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, leaderboard_score_config_1.LEADERBOARD_SCORE_SORT_CFG, leaderboard_score_config_1.LEADERBOARD_SCORE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.leaderboardScore.findMany,
            sortCfg: leaderboard_score_config_1.LEADERBOARD_SCORE_SORT_CFG,
            cursorDefaults: leaderboard_score_config_1.LEADERBOARD_SCORE_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('leaderboardScore.list.success', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Leaderboard');
    }
};
exports.listLeaderboardScore = listLeaderboardScore;
//# sourceMappingURL=leaderboard.score.service.js.map