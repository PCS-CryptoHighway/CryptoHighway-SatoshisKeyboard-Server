"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LFA_LEADERBOARD_CURSOR_DEFAULTS = exports.LFA_LEADERBOARD_SORT_CFG = exports.MARKET_LEADERBOARD_CURSOR_DEFAULTS = exports.MARKET_LEADERBOARD_SORT_CFG = exports.MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS = exports.MERGEFALL_LEADERBOARD_SORT_CFG = exports.FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS = exports.FIGHT_ARENA_LEADERBOARD_SORT_CFG = exports.MINERIFT_LEADERBOARD_CURSOR_DEFAULTS = exports.MINERIFT_LEADERBOARD_SORT_CFG = exports.ACTIVE_LEADERBOARDS = void 0;
exports.ACTIVE_LEADERBOARDS = ['minerift', 'fightarena', 'mergefall', 'market', 'lfa'];
exports.MINERIFT_LEADERBOARD_SORT_CFG = [
    { key: 'bestScoreMs', type: 'number', allowCursor: true, defaultDir: 'asc' },
    { key: 'bestScoredAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
    { key: 'bestRankInRoom', type: 'number', allowCursor: true, defaultDir: 'asc' },
];
exports.MINERIFT_LEADERBOARD_CURSOR_DEFAULTS = [
    { key: 'bestScoreMs', dir: 'asc' },
    { key: 'bestScoredAt', dir: 'asc' },
    { key: 'bestRankInRoom', dir: 'asc' },
];
// FightArena → winRate DESC, matches DESC, lastMatchAt ASC
exports.FIGHT_ARENA_LEADERBOARD_SORT_CFG = [
    { key: 'winRate', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'matches', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'lastMatchAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];
exports.FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS = [
    { key: 'winRate', dir: 'desc' },
    { key: 'matches', dir: 'desc' },
    { key: 'lastMatchAt', dir: 'asc' },
];
// Mergefall → bestScore DESC, bestFinishedAt ASC
exports.MERGEFALL_LEADERBOARD_SORT_CFG = [
    { key: 'bestScore', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'bestFinishedAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];
exports.MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS = [
    { key: 'bestScore', dir: 'desc' },
    { key: 'bestFinishedAt', dir: 'asc' },
];
// Market → avgPnlPercent DESC, positionsCount DESC, lastPositionClosedAt ASC
exports.MARKET_LEADERBOARD_SORT_CFG = [
    { key: 'avgPnlPercent', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'positionsCount', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'lastPositionClosedAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];
exports.MARKET_LEADERBOARD_CURSOR_DEFAULTS = [
    { key: 'avgPnlPercent', dir: 'desc' },
    { key: 'positionsCount', dir: 'desc' },
    { key: 'lastPositionClosedAt', dir: 'asc' },
];
// LFA → bestScore DESC, mr DESC, bestScoredAt ASC
exports.LFA_LEADERBOARD_SORT_CFG = [
    { key: 'bestScore', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'mr', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'bestScoredAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];
exports.LFA_LEADERBOARD_CURSOR_DEFAULTS = [
    { key: 'bestScore', dir: 'desc' },
    { key: 'mr', dir: 'desc' },
    { key: 'bestScoredAt', dir: 'asc' },
];
//# sourceMappingURL=leaderboard.config.js.map