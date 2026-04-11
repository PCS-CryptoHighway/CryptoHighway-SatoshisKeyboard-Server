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
const badge_service_1 = require("./badge/badge.service");
// ─── Drop thresholds (cumulative, rarest first) ─────────────────────────────
const DROP_LEGENDARY = 0.000009; // %0.0009 — Ancient +0 (level 1010)
const DROP_EPIC = 0.000099; // %0.009  — Paragon +0 (level 10)
const DROP_RARE = 0.000999; // %0.09   — Normal +0
const DROP_COMMON = 0.01; // %1      — Gold/Scroll
const DROPPABLE_ITEMS = [
    'ITM_001', 'ITM_002', 'ITM_003', 'ITM_004', 'ITM_005',
    'ITM_006', 'ITM_007', 'ITM_008', 'ITM_009', 'ITM_010',
    'ITM_011', 'ITM_012', 'ITM_013', 'ITM_014', 'ITM_015',
    'ITM_104', 'CPS_MASTER', 'MUGETSU_MASTER', 'ULTIMATE_MASTER',
    'MOMENTUM_LENS', 'PRISM_REFRACTOR', 'CRITICAL_OVERDRIVE',
];
// ─── Drop roller ─────────────────────────────────────────────────────────────
async function rollDrop(tx, userId) {
    const roll = Math.random();
    let itemCode;
    let level;
    let rarity;
    let quantity = 1;
    if (roll < DROP_LEGENDARY) {
        itemCode = DROPPABLE_ITEMS[Math.floor(Math.random() * DROPPABLE_ITEMS.length)];
        level = 1010;
        rarity = 'legendary';
    }
    else if (roll < DROP_EPIC) {
        itemCode = DROPPABLE_ITEMS[Math.floor(Math.random() * DROPPABLE_ITEMS.length)];
        level = 10;
        rarity = 'epic';
    }
    else if (roll < DROP_RARE) {
        itemCode = DROPPABLE_ITEMS[Math.floor(Math.random() * DROPPABLE_ITEMS.length)];
        level = 0;
        rarity = 'rare';
    }
    else if (roll < DROP_COMMON) {
        const utilRoll = Math.random();
        if (utilRoll < 0.5) {
            itemCode = 'GOLD';
            quantity = Math.floor(Math.random() * 10) + 1;
        }
        else if (utilRoll < 0.75) {
            itemCode = 'REFINEMENT_BOOST_SCROLL';
        }
        else {
            itemCode = 'REFINEMENT_COPY_SCROLL';
        }
        level = 0;
        rarity = 'common';
    }
    else {
        return null;
    }
    const itemDef = await tx.item.findUnique({ where: { itemCode } });
    if (!itemDef) {
        logger_1.default.warn('lfa.drop.item_not_found', { itemCode });
        return null;
    }
    // Add to inventory
    const existing = await tx.userItem.findUnique({
        where: { user_item_unique_user_item: { userId, itemId: itemDef.id, level } },
    });
    if (existing) {
        await tx.userItem.update({
            where: { id: existing.id },
            data: { quantity: { increment: quantity } },
        });
    }
    else {
        await tx.userItem.create({
            data: { userId, itemId: itemDef.id, level, quantity },
        });
    }
    logger_1.default.info('lfa.drop.granted', { userId, itemCode, level, quantity, rarity });
    return { itemCode, name: itemDef.name, quantity, level, rarity, imageUrl: itemDef.imageUrl };
}
// ═════════════════════════════════════════════════════════════════════════════
// CLAIM — returns P1X earned + score + drops
// ═════════════════════════════════════════════════════════════════════════════
const claimLfa = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa_schema_1.lfaClaimCommandSchema, cmd);
        const { userId, combo } = parsed;
        return await db_1.default.$transaction(async (tx) => {
            // 1. ULTIMATE_MASTER multiplier
            const equippedUltimate = await tx.userItemEquipment.findFirst({
                where: { userId, gameSlug: 'lfa', userItem: { item: { itemCode: 'ULTIMATE_MASTER' } } },
                include: { userItem: true },
            });
            let finalAmount = combo;
            if (equippedUltimate) {
                const stats = (0, item_blueprint_1.calculateItemStats)('ULTIMATE_MASTER', equippedUltimate.userItem.level);
                if (stats?.usdMultiplier) {
                    finalAmount = combo * stats.usdMultiplier;
                }
            }
            // 2. Badge passive bonus
            const badgePassives = await (0, badge_service_1.getActiveBadgePassives)(userId);
            if (badgePassives?.usdMultiplier) {
                finalAmount += combo * badgePassives.usdMultiplier;
            }
            // 3. Deposit P1X
            await (0, wallet_service_1.depositFunds)(tx, { userId, amount: finalAmount });
            // 4. Roll drop
            const drop = await rollDrop(tx, userId);
            return {
                p1xEarned: finalAmount,
                score: combo,
                drops: drop ? [drop] : [],
            };
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Lfa');
    }
};
exports.claimLfa = claimLfa;
// ═════════════════════════════════════════════════════════════════════════════
// SCORE
// ═════════════════════════════════════════════════════════════════════════════
const submitLfaScore = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa_schema_1.lfaSubmitScoreCommandSchema, cmd);
        const { userId, score, mr } = parsed;
        const scoredAt = new Date();
        await db_1.default.lFAScoreEntry.create({
            data: { userId, score, mr, scoredAt },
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
// ═════════════════════════════════════════════════════════════════════════════
// STATS
// ═════════════════════════════════════════════════════════════════════════════
function resolveCurrentPeriod(type) {
    const now = new Date();
    const periods = (0, time_1.getPeriodStartsForDate)(now);
    const match = periods.find(p => p.periodType === type);
    return { periodStart: match ? match.periodStart : new Date(0) };
}
const getUserLfaStats = async (userId, periodType = 'DAILY') => {
    const { periodStart } = resolveCurrentPeriod(periodType);
    const bestEntry = await db_1.default.lfaLeaderboard.findUnique({
        where: { userId_periodType_periodStart: { userId, periodType, periodStart } },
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
        where: { userId, scoredAt: { gte: periodStart } },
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
            ? { score: bestEntry.bestScore.toString(), mr: bestEntry.mr.toString(), rank: bestRank?.toString() ?? null }
            : null,
        last: lastEntry
            ? {
                score: lastEntry.score.toString(),
                mr: lastEntry.mr.toString(),
                rank: lastRank?.toString() ?? null,
                isBest: bestEntry ? lastEntry.score === bestEntry.bestScore && lastEntry.mr === bestEntry.mr : true,
            }
            : null,
    };
};
exports.getUserLfaStats = getUserLfaStats;
//# sourceMappingURL=lfa.service.js.map