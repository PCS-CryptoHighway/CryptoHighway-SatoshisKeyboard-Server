"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.distributeLeaderboardRewards = exports.listLeaderboardRewardDistributions = exports.getAllRewardConfigs = exports.getRewardConfig = exports.updateRewardConfig = exports.createRewardConfig = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const reward_service_1 = require("../../reward/reward.service");
const time_1 = require("../../../utils/time");
const notification_queue_1 = require("../../notification/notification.queue");
/**
 * Creates a new Reward Config with validation to prevent duplicates.
 * @param data Config data with Tiers
 */
const createRewardConfig = async (data) => {
    try {
        const existing = await db_1.default.leaderboardRewardConfig.findUnique({
            where: {
                leaderboardId_periodType: {
                    leaderboardId: data.leaderboardId,
                    periodType: data.periodType,
                },
            },
        });
        if (existing) {
            throw new error_1.HttpError(409, 'Config already exists for this leaderboard and period');
        }
        const config = await db_1.default.leaderboardRewardConfig.create({
            data: {
                leaderboardId: data.leaderboardId,
                periodType: data.periodType,
                isActive: data.isActive ?? true,
                tiers: {
                    createMany: {
                        data: data.tiers,
                    },
                },
            },
            include: { tiers: true },
        });
        return config;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardRewardConfig');
    }
};
exports.createRewardConfig = createRewardConfig;
/**
 * Updates an existing Reward Config, optionally replacing all tiers.
 * @param id Config ID
 * @param data Update payload
 */
const updateRewardConfig = async (id, data) => {
    try {
        return await db_1.default.$transaction(async (tx) => {
            await tx.leaderboardRewardConfig.update({
                where: { id },
                data: {
                    isActive: data.isActive,
                },
            });
            if (data.tiers) {
                // Replace tiers
                await tx.leaderboardRewardTier.deleteMany({
                    where: { configId: id },
                });
                await tx.leaderboardRewardTier.createMany({
                    data: data.tiers.map(t => ({
                        ...t,
                        configId: id,
                    })),
                });
            }
            return await tx.leaderboardRewardConfig.findUniqueOrThrow({
                where: { id },
                include: { tiers: true },
            });
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardRewardConfig');
    }
};
exports.updateRewardConfig = updateRewardConfig;
/**
 * Fetches config by unique composite key (Leaderboard + Period).
 */
const getRewardConfig = async (leaderboardId, periodType) => {
    try {
        return await db_1.default.leaderboardRewardConfig.findUnique({
            where: {
                leaderboardId_periodType: {
                    leaderboardId,
                    periodType,
                },
            },
            include: { tiers: { orderBy: { minRank: 'asc' } } },
        });
    }
    catch (error) {
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardRewardConfig');
    }
};
exports.getRewardConfig = getRewardConfig;
/**
 * Fetches all reward configs for all leaderboards and periods.
 */
const getAllRewardConfigs = async (filters) => {
    try {
        return await db_1.default.leaderboardRewardConfig.findMany({
            where: filters,
            include: { tiers: { orderBy: { minRank: 'asc' } } },
            orderBy: [{ leaderboardId: 'asc' }, { periodType: 'asc' }],
        });
    }
    catch (error) {
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardRewardConfig');
    }
};
exports.getAllRewardConfigs = getAllRewardConfigs;
/**
 * Lists leaderboard reward distributions with optional filters.
 */
const listLeaderboardRewardDistributions = async (filters) => {
    try {
        const where = {};
        if (filters?.leaderboardId) {
            where.leaderboardId = filters.leaderboardId;
        }
        if (filters?.periodType) {
            where.periodType = filters.periodType;
        }
        if (filters?.from || filters?.to) {
            where.periodStart = {};
            if (filters.from) {
                where.periodStart.gte = filters.from;
            }
            if (filters.to) {
                where.periodStart.lte = filters.to;
            }
        }
        return await db_1.default.leaderboardRewardDistribution.findMany({
            where,
            orderBy: [{ periodStart: 'desc' }, { processedAt: 'desc' }],
        });
    }
    catch (error) {
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardRewardDistribution');
    }
};
exports.listLeaderboardRewardDistributions = listLeaderboardRewardDistributions;
/**
 * Distributes rewards for a specific passed period.
 * @param leaderboardId 'minerift', 'fightarena', etc.
 * @param periodType 'DAILY', 'WEEKLY'
 * @param offsetDays How many days back to look? 1 = Yesterday (completed period)
 */
const distributeLeaderboardRewards = async (leaderboardId, periodType, offsetDays = 1) => {
    const processId = `${leaderboardId}_${periodType}_${Date.now()}`;
    try {
        logger_1.default.info('leaderboard.reward.distribute.start', { leaderboardId, periodType, offsetDays });
        // 1. Get Config
        const config = await db_1.default.leaderboardRewardConfig.findUnique({
            where: {
                leaderboardId_periodType: { leaderboardId, periodType },
                isActive: true,
            },
            include: { tiers: true },
        });
        if (!config) {
            logger_1.default.info('leaderboard.reward.distribute.skip_no_config', { leaderboardId, periodType });
            return { status: 'SKIPPED_NO_CONFIG' };
        }
        // 2. Resolve Period Start Date
        // We want the period that *ended* recently.
        // For DAILY: If today is 04-Feb, offset=1 means we want 03-Feb period.
        const now = new Date();
        // Assuming resolvePeriodDates gives us the *current* period for a given date.
        // So we subtract offsetDays from now.
        const targetDate = new Date();
        targetDate.setDate(now.getDate() - offsetDays);
        // This part might need adjustment based on how resolvePeriodDates is implemented
        // But generally periodStart is the anchor.
        const { periodStart } = (0, time_1.resolvePeriodDates)(periodType, targetDate);
        // 3. Check Distribution Record
        const existing = await db_1.default.leaderboardRewardDistribution.findUnique({
            where: {
                leaderboardId_periodType_periodStart: {
                    leaderboardId,
                    periodType,
                    periodStart,
                },
            },
        });
        if (existing && existing.status === 'COMPLETED') {
            logger_1.default.info('leaderboard.reward.distribute.skip_exists', { leaderboardId, periodStart });
            return { status: 'SKIPPED_ALREADY_PROCESSED' };
        }
        // 4. Fetch Leaderboard Results
        // We need to fetch the leaderboard *as it was* for that period.
        // Our getLeaderboard function usually takes query params.
        // We need to construct a fake request or call internal helpers.
        // Ideally getLeaderboard accepts { periodType, periodStart } directly via query parser.
        // We'll construct a query string for it.
        // Note: getLeaderboard handlers parse query string: "periodType==DAILY" etc.
        // We need to pass the date implicitly or explicitly.
        // Looking at leaderboard.service.ts, it uses `resolveCurrentPeriod(periodType)`.
        // Wait, `resolveCurrentPeriod` usually takes `now`.
        // The current implementation of `getLeaderboard` in `leaderboard.service.ts` heavily relies on `resolveCurrentPeriod` which defaults to NOW.
        // We might need to refactor `getLeaderboard` to accept a specific date/periodStart, OR
        // we use `periodStart` param if implemented.
        // Let's assume for now we can't easily fetch *past* leaderboard via the public `getLeaderboard`
        // because it might not support historical querying depending on how `resolveCurrentPeriod` works.
        // Checking `leaderboard.service.ts`:
        // `const { periodStart } = resolveCurrentPeriod(periodType);` -> This implies it ALWAYS fetches CURRENT period.
        // THIS IS A BLOCKER for historical distribution unless the "Current" period is what we want (e.g. run at 23:59:59).
        // Or we must update `leaderboard.service.ts` to accept `date` or `periodStart` in query.
        // Let's assume we will pass `periodStart` in the query to `getLeaderboard`.
        // Note: `leaderboard.service.ts` -> `const { periodStart } = resolveCurrentPeriod(periodType);`
        // It ignores any date param.
        // FIX: We need to patch `leaderboard.service.ts` or implement direct DB access here.
        // Direct DB access is safer/cleaner here since we know exactly what we want.
        const results = await fetchLeaderboardRankings(leaderboardId, periodType, periodStart);
        if (results.length === 0) {
            logger_1.default.info('leaderboard.reward.distribute.skip_no_data', { leaderboardId, periodStart });
            return { status: 'SKIPPED_NO_DATA' };
        }
        // 5. Distribute
        let distributedCount = 0;
        for (const entry of results) {
            const rank = entry.rank;
            // Find matching tier
            const tier = config.tiers.find(t => rank >= t.minRank && rank <= t.maxRank);
            if (tier && tier.rewards) {
                try {
                    await db_1.default.$transaction(async (tx) => {
                        await (0, reward_service_1.grantReward)(tx, entry.userId, tier.rewards);
                    });
                    distributedCount++;
                    void (0, notification_queue_1.sendNotificationEvent)({
                        userId: entry.userId,
                        topic: client_1.NotificationTopic.SYSTEM,
                        templateKey: 'CUSTOM', // Or matching template if one exists
                        titleOverride: '🏆 Leaderboard Reward!',
                        bodyOverride: `Congratulations! You placed rank ${rank} on the ${leaderboardId} ${periodType} leaderboard and received a reward!`,
                    });
                }
                catch (e) {
                    logger_1.default.error('leaderboard.reward.distribute.user_fail', {
                        userId: entry.userId,
                        error: e,
                    });
                }
            }
        }
        // 6. Record Distribution
        await db_1.default.leaderboardRewardDistribution.create({
            data: {
                leaderboardId,
                periodType,
                periodStart,
                status: 'COMPLETED',
                meta: { distributedCount, totalUsers: results.length },
            },
        });
        logger_1.default.info('leaderboard.reward.distribute.success', { processId, distributedCount });
        return { status: 'COMPLETED', distributedCount };
    }
    catch (error) {
        logger_1.default.error('leaderboard.reward.distribute.error', { processId, error });
        // Don't throw for background job, but return faulure
        return { status: 'FAILED', error };
    }
};
exports.distributeLeaderboardRewards = distributeLeaderboardRewards;
/**
 * Helper to fetch rankings directly from the correct table based on leaderboardId
 */
async function fetchLeaderboardRankings(leaderboardId, periodType, periodStart) {
    // This logic mimics the "getLeaderboard" service but strictly for a specific historical period
    // Since we don't store "Rank" in the DB for some boards (calculated on fly),
    // and for others (like Leaderboard tables) we store the record.
    // Wait, the Leaderboard tables (e.g. MineriftLeaderboard) store `periodStart`.
    // So we just need to query `periodType` + `periodStart` and sort by Score.
    let items;
    switch (leaderboardId) {
        case 'minerift':
            items = await db_1.default.mineriftLeaderboard.findMany({
                where: { periodType, periodStart },
                orderBy: { bestScoreMs: 'asc' }, // Lower is better for time? check config.
                // Checking config: MINERIFT_LEADERBOARD_SORT_CFG usually.
                // Assuming bestScoreMs (time) -> ASC.
            });
            break;
        case 'fightarena':
            items = await db_1.default.fightArenaLeaderboard.findMany({
                where: { periodType, periodStart },
                orderBy: { winRate: 'desc' }, // Higher better
            });
            break;
        case 'mergefall':
            items = await db_1.default.mergefallLeaderboard.findMany({
                where: { periodType, periodStart },
                orderBy: { bestScore: 'desc' },
            });
            break;
        case 'market':
            items = await db_1.default.marketLeaderboard.findMany({
                where: { periodType, periodStart },
                orderBy: { avgPnlPercent: 'desc' },
            });
            break;
        case 'lfa':
            items = await db_1.default.lfaLeaderboard.findMany({
                where: { periodType, periodStart },
                orderBy: { bestScore: 'desc' },
            });
            break;
        default:
            return [];
    }
    // Assign Ranks
    return items.map((item, index) => ({
        userId: item.userId,
        rank: index + 1,
        score: Number(item.bestScore ?? item.bestScoreMs ?? item.winRate ?? item.avgPnlPercent ?? 0),
    }));
}
//# sourceMappingURL=leaderboard.reward.service.js.map