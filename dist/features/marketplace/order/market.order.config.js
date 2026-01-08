"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MARKET_ORDER_CURSOR_DEFAULTS = exports.MARKET_ORDER_SORT_CFG = void 0;
exports.MARKET_ORDER_SORT_CFG = [
    { key: 'createdAt', type: 'date', defaultDir: 'desc', allowCursor: true },
    { key: 'price', type: 'number', defaultDir: 'asc', allowCursor: true },
    { key: 'id', type: 'string', defaultDir: 'asc', allowCursor: true, forceTieBreaker: true },
];
exports.MARKET_ORDER_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'asc' },
];
//# sourceMappingURL=market.order.config.js.map