"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WALLET_USD_LEADERBOARD_CURSOR_DEFAULTS = exports.WALLET_USD_LEADERBOARD_SORT_CFG = void 0;
exports.WALLET_USD_LEADERBOARD_SORT_CFG = [
    { key: 'p1xBalance', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.WALLET_USD_LEADERBOARD_CURSOR_DEFAULTS = [
    { key: 'p1xBalance', dir: 'desc' },
    { key: 'createdAt', dir: 'desc' },
];
//# sourceMappingURL=wallet.config.js.map