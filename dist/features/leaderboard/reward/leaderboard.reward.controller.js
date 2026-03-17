"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRewardConfigHandler = createRewardConfigHandler;
exports.updateRewardConfigHandler = updateRewardConfigHandler;
exports.getRewardConfigHandler = getRewardConfigHandler;
exports.getAllRewardConfigsHandler = getAllRewardConfigsHandler;
exports.manualDistributionHandler = manualDistributionHandler;
exports.listDistributionsHandler = listDistributionsHandler;
const leaderboard_reward_schema_1 = require("./leaderboard.reward.schema");
const leaderboard_reward_service_1 = require("./leaderboard.reward.service");
/**
 * Creates a new reward configuration for a leaderboard and period.
 */
async function createRewardConfigHandler(req, res, next) {
    try {
        const { body } = leaderboard_reward_schema_1.createRewardConfigSchema.parse(req);
        const result = await (0, leaderboard_reward_service_1.createRewardConfig)(body);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
/**
 * Updates an existing reward configuration.
 */
async function updateRewardConfigHandler(req, res, next) {
    try {
        const { body, params } = leaderboard_reward_schema_1.updateRewardConfigSchema.parse(req);
        const result = await (0, leaderboard_reward_service_1.updateRewardConfig)(params.id, body);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
/**
 * Retrieves reward configuration for a specific leaderboard and period type.
 */
async function getRewardConfigHandler(req, res, next) {
    try {
        const { leaderboardId, periodType } = req.query;
        // Simple validation if needed, or rely on service null check
        if (!leaderboardId || !periodType) {
            return res.status(400).json({ error: 'leaderboardId and periodType are required' });
        }
        const result = await (0, leaderboard_reward_service_1.getRewardConfig)(leaderboardId, periodType);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
/**
 * Retrieves all reward configs with optional filtering.
 */
async function getAllRewardConfigsHandler(req, res, next) {
    try {
        const { leaderboardId, isActive } = req.query;
        const filters = {};
        if (leaderboardId)
            filters.leaderboardId = leaderboardId;
        if (isActive !== undefined)
            filters.isActive = isActive === 'true';
        const result = await (0, leaderboard_reward_service_1.getAllRewardConfigs)(filters);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
/**
 * Manually triggers the distribution of rewards for a past period.
 * Currently synchronous, but should be used with caution for large datasets.
 */
async function manualDistributionHandler(req, res, next) {
    try {
        const { body } = leaderboard_reward_schema_1.manualDistributionSchema.parse(req);
        // Asynchronously trigger distribution? OR await it?
        // For admin manual trigger, awaiting is usually fine if process is not huge.
        // If huge, we should offload to queue. For now, let's await.
        const result = await (0, leaderboard_reward_service_1.distributeLeaderboardRewards)(body.leaderboardId, body.periodType, body.offsetDays);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
/**
 * Lists leaderboard reward distributions for admin inspection.
 */
async function listDistributionsHandler(req, res, next) {
    try {
        const { query } = leaderboard_reward_schema_1.listDistributionsSchema.parse(req);
        const fromDate = query.from ? new Date(query.from) : undefined;
        const toDate = query.to ? new Date(query.to) : undefined;
        const result = await (0, leaderboard_reward_service_1.listLeaderboardRewardDistributions)({
            leaderboardId: query.leaderboardId,
            periodType: query.periodType,
            from: fromDate,
            to: toDate,
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=leaderboard.reward.controller.js.map