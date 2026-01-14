"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleLeaderboardJob = handleLeaderboardJob;
const library_1 = require("@prisma/client/runtime/library");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const time_1 = require("../../utils/time");
async function handleLeaderboardJob(payload) {
    switch (payload.kind) {
        case 'MINERIFT':
            return handleMineriftLeaderboard(payload);
        case 'FIGHT_ARENA':
            return handleFightArenaLeaderboard(payload);
        case 'MERGEFALL':
            return handleMergefallLeaderboard(payload);
        case 'MARKET':
            return handleMarketLeaderboard(payload);
        case 'LFA':
            return handleLfaLeaderboard(payload);
        default: {
            const _exhaustive = payload;
            logger_1.default.warn('[LeaderboardHandler] unknown payload kind', payload);
        }
    }
}
/* ---------------- MINERIFT ---------------- */
async function handleMineriftLeaderboard(job) {
    const scoredAt = new Date(job.scoredAt);
    const periods = (0, time_1.getPeriodStartsForDate)(scoredAt);
    logger_1.default.debug('[LeaderboardHandler] MINERIFT start', { job });
    for (const { periodType, periodStart } of periods) {
        await db_1.default.$transaction(async (tx) => {
            const existing = await tx.mineriftLeaderboard.findUnique({
                where: {
                    userId_periodType_periodStart: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                    },
                },
            });
            const playCountInc = 1;
            if (!existing) {
                await tx.mineriftLeaderboard.create({
                    data: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                        bestScoreMs: job.scoreMs,
                        bestScoredAt: scoredAt,
                        bestRankInRoom: job.rankInRoom,
                        bestRoomId: job.roomId,
                        playCount: playCountInc,
                    },
                });
                return;
            }
            // Daha iyi mi? (daha düşük ms, sonra daha erken scoredAt, sonra daha düşük rankInRoom)
            const isBetter = job.scoreMs < existing.bestScoreMs ||
                (job.scoreMs === existing.bestScoreMs &&
                    (scoredAt < existing.bestScoredAt ||
                        (scoredAt.getTime() === existing.bestScoredAt.getTime() &&
                            job.rankInRoom < existing.bestRankInRoom)));
            await tx.mineriftLeaderboard.update({
                where: { id: existing.id },
                data: isBetter
                    ? {
                        bestScoreMs: job.scoreMs,
                        bestScoredAt: scoredAt,
                        bestRankInRoom: job.rankInRoom,
                        bestRoomId: job.roomId,
                        playCount: existing.playCount + playCountInc,
                    }
                    : {
                        playCount: existing.playCount + playCountInc,
                    },
            });
        });
    }
    logger_1.default.debug('[LeaderboardHandler] MINERIFT done', { userId: job.userId });
}
/* ---------------- FIGHT ARENA ---------------- */
async function handleFightArenaLeaderboard(job) {
    const finishedAt = new Date(job.finishedAt);
    const periods = (0, time_1.getPeriodStartsForDate)(finishedAt);
    const winInc = job.didWin ? 1 : 0;
    const lossInc = job.didWin ? 0 : 1;
    logger_1.default.debug('[LeaderboardHandler] FIGHT_ARENA start', { job });
    for (const { periodType, periodStart } of periods) {
        await db_1.default.$transaction(async (tx) => {
            const existing = await tx.fightArenaLeaderboard.findUnique({
                where: {
                    userId_periodType_periodStart: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                    },
                },
            });
            if (!existing) {
                const matches = 1;
                const wins = winInc;
                const losses = lossInc;
                const winRate = matches > 0 ? new library_1.Decimal((wins * 100) / matches) : new library_1.Decimal(0);
                await tx.fightArenaLeaderboard.create({
                    data: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                        wins,
                        losses,
                        matches,
                        winRate,
                        lastMatchAt: finishedAt,
                    },
                });
                return;
            }
            const wins = existing.wins + winInc;
            const losses = existing.losses + lossInc;
            const matches = existing.matches + 1;
            const winRate = matches > 0 ? new library_1.Decimal((wins * 100) / matches) : new library_1.Decimal(0);
            await tx.fightArenaLeaderboard.update({
                where: { id: existing.id },
                data: {
                    wins,
                    losses,
                    matches,
                    winRate,
                    lastMatchAt: finishedAt,
                },
            });
        });
    }
    logger_1.default.debug('[LeaderboardHandler] FIGHT_ARENA done', { userId: job.userId });
}
/* ---------------- MERGEFALL ---------------- */
async function handleMergefallLeaderboard(job) {
    const finishedAt = new Date(job.finishedAt);
    const periods = (0, time_1.getPeriodStartsForDate)(finishedAt);
    logger_1.default.debug('[LeaderboardHandler] MERGEFALL start', { job });
    for (const { periodType, periodStart } of periods) {
        await db_1.default.$transaction(async (tx) => {
            const existing = await tx.mergefallLeaderboard.findUnique({
                where: {
                    userId_periodType_periodStart: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                    },
                },
            });
            if (!existing) {
                await tx.mergefallLeaderboard.create({
                    data: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                        bestScore: job.score,
                        bestRunId: job.runId,
                        bestFinishedAt: finishedAt,
                        playCount: 1,
                    },
                });
                return;
            }
            const isBetter = job.score > existing.bestScore;
            await tx.mergefallLeaderboard.update({
                where: { id: existing.id },
                data: isBetter
                    ? {
                        bestScore: job.score,
                        bestRunId: job.runId,
                        bestFinishedAt: finishedAt,
                        playCount: existing.playCount + 1,
                    }
                    : {
                        playCount: existing.playCount + 1,
                    },
            });
        });
    }
    logger_1.default.debug('[LeaderboardHandler] MERGEFALL done', { userId: job.userId });
}
/* ---------------- MARKET ---------------- */
async function handleMarketLeaderboard(job) {
    const closedAt = new Date(job.closedAt);
    const periods = (0, time_1.getPeriodStartsForDate)(closedAt);
    const pnlPercent = new library_1.Decimal(job.pnlPercent);
    logger_1.default.debug('[LeaderboardHandler] MARKET start', { job });
    for (const { periodType, periodStart } of periods) {
        await db_1.default.$transaction(async (tx) => {
            const existing = await tx.marketLeaderboard.findUnique({
                where: {
                    userId_periodType_periodStart: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                    },
                },
            });
            if (!existing) {
                await tx.marketLeaderboard.create({
                    data: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                        positionsCount: 1,
                        sumPnlPercent: pnlPercent,
                        avgPnlPercent: pnlPercent,
                        lastPositionClosedAt: closedAt,
                    },
                });
                return;
            }
            const positionsCount = existing.positionsCount + 1;
            const sumPnlPercent = existing.sumPnlPercent.plus(pnlPercent);
            const avgPnlPercent = sumPnlPercent.div(positionsCount);
            await tx.marketLeaderboard.update({
                where: { id: existing.id },
                data: {
                    positionsCount,
                    sumPnlPercent,
                    avgPnlPercent,
                    lastPositionClosedAt: closedAt,
                },
            });
        });
    }
    logger_1.default.debug('[LeaderboardHandler] MARKET done', { userId: job.userId });
}
/* ---------------- LFA ---------------- */
async function handleLfaLeaderboard(job) {
    const scoredAt = new Date(job.scoredAt);
    const periods = (0, time_1.getPeriodStartsForDate)(scoredAt);
    // job.score ve job.mr artık aynı değer (combo)
    const combo = job.score;
    logger_1.default.debug('[LeaderboardHandler] LFA start', { job, combo });
    for (const { periodType, periodStart } of periods) {
        await db_1.default.$transaction(async (tx) => {
            const existing = await tx.lfaLeaderboard.findUnique({
                where: {
                    userId_periodType_periodStart: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                    },
                },
            });
            if (!existing) {
                await tx.lfaLeaderboard.create({
                    data: {
                        userId: job.userId,
                        periodType,
                        periodStart,
                        bestScore: combo,
                        mr: combo, // legacy uyumluluk
                        bestScoredAt: scoredAt,
                        playCount: 1,
                    },
                });
                return;
            }
            // Sadece combo karşılaştırması - en yüksek combo kazanır
            const isBetter = combo > existing.bestScore;
            await tx.lfaLeaderboard.update({
                where: { id: existing.id },
                data: isBetter
                    ? {
                        bestScore: combo,
                        mr: combo, // legacy uyumluluk
                        bestScoredAt: scoredAt,
                        playCount: existing.playCount + 1,
                    }
                    : {
                        playCount: existing.playCount + 1,
                    },
            });
        });
    }
    logger_1.default.debug('[LeaderboardHandler] LFA done', { userId: job.userId, combo });
}
//# sourceMappingURL=leaderboard.handler.js.map