"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUserRewardCampaignForUser = exports.findActiveNewUserRewardCampaign = exports.getRewardCampaigns = exports.getRewardCampaignById = exports.updateRewardCampaign = exports.createRewardCampaign = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const error_1 = require("../../../core/types/error");
const reward_campaign_schema_1 = require("./reward.campaign.schema");
const deployment_by_1 = require("../../../utils/deployment-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const filter_parser_1 = require("../../../utils/filter-parser");
const reward_campaign_config_1 = require("./reward.campaign.config");
const DEFAULT_DURATION_DAYS = 30;
const DEFAULT_DAILY_REWARD_USD = new client_1.Prisma.Decimal('100000');
const createRewardCampaign = async (data) => {
    try {
        logger_1.default.debug('reward.campaign.create.start', { data });
        const input = (0, validate_1.validate)(reward_campaign_schema_1.createRewardCampaignCommandSchema, data);
        const durationDays = input.durationDays ?? DEFAULT_DURATION_DAYS;
        const type = input.type ?? client_1.RewardCampaignType.NEW_USER_DAILY;
        let tasks = input.tasks ?? [];
        if (!tasks.length && type === client_1.RewardCampaignType.NEW_USER_DAILY) {
            // Eğer task listesi verilmediyse: 1..durationDays arası her güne aynı görevi yaz
            tasks = Array.from({ length: durationDays }, (_, idx) => ({
                dayIndex: idx + 1,
                taskType: client_1.RewardTaskType.APPLY_SIGNAL_ONCE,
                rewardUsd: DEFAULT_DAILY_REWARD_USD,
            }));
        }
        else {
            // dayIndex vermediyse sırayla doldur
            let currentDay = 1;
            tasks = tasks.map(t => {
                const dayIndex = t.dayIndex ?? currentDay++;
                return {
                    ...t,
                    dayIndex,
                    taskType: t.taskType ?? client_1.RewardTaskType.APPLY_SIGNAL_ONCE,
                    rewardUsd: t.rewardUsd ?? DEFAULT_DAILY_REWARD_USD,
                };
            });
        }
        const totalPotentialRewardUsd = tasks.reduce((acc, t) => {
            const val = t.rewardUsd ?? new client_1.Prisma.Decimal(0);
            return acc.plus(val);
        }, new client_1.Prisma.Decimal(0));
        const result = await db_1.default.$transaction(async (tx) => {
            const campaign = await tx.rewardCampaign.create({
                data: {
                    name: input.name,
                    type,
                    durationDays,
                    isActive: input.isActive ?? true,
                    totalPotentialRewardUsd,
                    maxParticipants: input.maxParticipants,
                    description: input.description,
                    rewards: input.rewards,
                },
            });
            if (tasks.length > 0) {
                await tx.rewardDailyTask.createMany({
                    data: tasks.map(t => ({
                        campaignId: campaign.id,
                        dayIndex: t.dayIndex,
                        taskType: t.taskType,
                        rewardUsd: t.rewardUsd,
                        rewards: t.rewards,
                        taskParams: t.taskParams ?? undefined,
                    })),
                    skipDuplicates: true,
                });
            }
            return campaign;
        });
        if (type === client_1.RewardCampaignType.FIRST_N_USERS && result.isActive) {
            // Trigger async backfill for existing users
            // Importing dynamically or at top level? Top level is better but watch for circular deps.
            // `reward.service.ts` imports `reward.campaign.service.ts` (createUserRewardCampaignForUser).
            // So importing `reward.service.ts` here creates a cycle:
            // reward.service -> reward.campaign.service -> reward.service.
            // We should use dynamic import or event queue to avoid cycle.
            // Using dynamic import for safety.
            Promise.resolve().then(() => __importStar(require('../reward.service'))).then(({ distributeToExistingUsers }) => {
                distributeToExistingUsers(result.id).catch(err => logger_1.default.error('reward.campaign.create.backfill_error', { err }));
            });
        }
        logger_1.default.info('reward.campaign.create.success', { id: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardCampaign');
    }
};
exports.createRewardCampaign = createRewardCampaign;
const updateRewardCampaign = async (data) => {
    try {
        logger_1.default.debug('reward.campaign.update.start', { data });
        const input = (0, validate_1.validate)(reward_campaign_schema_1.updateRewardCampaignCommandSchema, data);
        const campaign = await db_1.default.rewardCampaign.update({
            where: { id: input.id },
            data: {
                name: input.name,
                isActive: input.isActive,
                maxParticipants: input.maxParticipants,
                rewards: input.rewards, // allow updating implicit rewards
                description: input.description,
            },
        });
        if (campaign.type === client_1.RewardCampaignType.FIRST_N_USERS && campaign.isActive) {
            // Trigger backfill (idempotent safe)
            Promise.resolve().then(() => __importStar(require('../reward.service'))).then(({ distributeToExistingUsers }) => {
                distributeToExistingUsers(campaign.id).catch(err => logger_1.default.error('reward.campaign.update.backfill_error', { err }));
            });
        }
        logger_1.default.info('reward.campaign.update.success', { id: campaign.id });
        return campaign;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardCampaign');
    }
};
exports.updateRewardCampaign = updateRewardCampaign;
const getRewardCampaignById = async (id) => {
    try {
        const campaign = await db_1.default.rewardCampaign.findUnique({
            where: { id },
            include: { dailyTasks: true },
        });
        if (!campaign)
            throw new error_1.HttpError(404, 'Reward campaign not found');
        return campaign;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardCampaign');
    }
};
exports.getRewardCampaignById = getRewardCampaignById;
const getRewardCampaigns = async (req) => {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['name'],
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, reward_campaign_config_1.REWARD_CAMPAIGN_SORT_CFG, reward_campaign_config_1.REWARD_CAMPAIGN_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.rewardCampaign.findMany,
            sortCfg: reward_campaign_config_1.REWARD_CAMPAIGN_SORT_CFG,
            cursorDefaults: reward_campaign_config_1.REWARD_CAMPAIGN_CURSOR_DEFAULTS,
            where: baseWhere,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardCampaign');
    }
};
exports.getRewardCampaigns = getRewardCampaigns;
const findActiveNewUserRewardCampaign = async () => {
    return db_1.default.rewardCampaign.findFirst({
        where: {
            isActive: true,
            type: client_1.RewardCampaignType.NEW_USER_DAILY,
        },
        orderBy: {
            createdAt: 'desc',
        },
    });
};
exports.findActiveNewUserRewardCampaign = findActiveNewUserRewardCampaign;
const createUserRewardCampaignForUser = async (userId) => {
    const campaign = await (0, exports.findActiveNewUserRewardCampaign)();
    if (!campaign) {
        logger_1.default.debug('reward.userCampaign.skip_no_active_campaign', { userId });
        return null;
    }
    const existing = await db_1.default.userRewardCampaign.findFirst({
        where: {
            userId,
            campaignId: campaign.id,
        },
    });
    if (existing) {
        logger_1.default.debug('reward.userCampaign.exists', { userId, campaignId: campaign.id });
        return existing;
    }
    const now = new Date();
    const startDate = startOfUtcDay(now);
    const endDate = addDays(startDate, campaign.durationDays - 1);
    const created = await db_1.default.$transaction(async (tx) => {
        const userCampaign = await tx.userRewardCampaign.create({
            data: {
                userId,
                campaignId: campaign.id,
                status: client_1.UserRewardStatus.ACTIVE,
                startDate,
                endDate,
            },
        });
        const days = Array.from({ length: campaign.durationDays }, (_, idx) => ({
            userId,
            campaignId: campaign.id,
            userCampaignId: userCampaign.id,
            dayIndex: idx + 1,
            date: addDays(startDate, idx),
        }));
        await tx.userRewardProgress.createMany({
            data: days,
            skipDuplicates: true,
        });
        return userCampaign;
    });
    logger_1.default.info('reward.userCampaign.created', { userId, campaignId: campaign.id });
    return created;
};
exports.createUserRewardCampaignForUser = createUserRewardCampaignForUser;
const startOfUtcDay = (d) => {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
const addDays = (d, days) => {
    const ms = d.getTime() + days * 24 * 60 * 60 * 1000;
    return new Date(ms);
};
//# sourceMappingURL=reward.campaign.service.js.map