"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MARKET_TRADE_CURSOR_DEFAULTS = exports.MARKET_TRADE_SORT_CFG = void 0;
exports.MARKET_TRADE_SORT_CFG = [
    { key: 'executedAt', type: 'date', defaultDir: 'desc', allowCursor: true },
    { key: 'id', type: 'string', defaultDir: 'asc', allowCursor: true, forceTieBreaker: true },
];
exports.MARKET_TRADE_CURSOR_DEFAULTS = [
    { key: 'executedAt', dir: 'desc' },
    { key: 'id', dir: 'asc' },
];
//# sourceMappingURL=market.trade.config.js.map