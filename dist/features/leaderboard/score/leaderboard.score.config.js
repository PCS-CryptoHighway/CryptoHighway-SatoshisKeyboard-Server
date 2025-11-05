"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEADERBOARD_SCORE_CURSOR_DEFAULTS = exports.LEADERBOARD_SCORE_SORT_CFG = void 0;
exports.LEADERBOARD_SCORE_SORT_CFG = [
    {
        key: 'score',
        type: 'number',
        allowCursor: true,
        defaultDir: 'desc',
    },
    {
        key: 'updatedAt',
        type: 'date',
        allowCursor: true,
        defaultDir: 'desc',
    },
];
exports.LEADERBOARD_SCORE_CURSOR_DEFAULTS = [
    { key: 'score', dir: 'desc' },
    { key: 'updatedAt', dir: 'desc' },
];
//# sourceMappingURL=leaderboard.score.config.js.map