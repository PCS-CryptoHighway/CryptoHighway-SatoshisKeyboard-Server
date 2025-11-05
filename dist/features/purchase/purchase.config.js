"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PURCHASE_CURSOR_DEFAULTS = exports.PURCHASE_SORT_CFG = void 0;
exports.PURCHASE_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.PURCHASE_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=purchase.config.js.map