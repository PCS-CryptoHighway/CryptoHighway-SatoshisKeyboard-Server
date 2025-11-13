"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.P2PTRADE_CURSOR_DEFAULTS = exports.P2PTRADE_SORT_CFG = void 0;
exports.P2PTRADE_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.P2PTRADE_CURSOR_DEFAULTS = [
    { key: 'id', dir: 'desc' },
    { key: 'createdAt', dir: 'desc' },
];
//# sourceMappingURL=trade.config.js.map