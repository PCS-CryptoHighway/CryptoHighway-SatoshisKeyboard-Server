"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SALE_CURSOR_DEFAULTS = exports.SALE_SORT_CFG = exports.ITEM_CURSOR_DEFAULTS = exports.ITEM_SORT_CFG = exports.BID_SORT_CFG = exports.BID_CURSOR_DEFAULTS = void 0;
exports.BID_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'bid', dir: 'desc' },
    { key: 'status', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
exports.BID_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'bid', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'status', type: 'string', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.ITEM_SORT_CFG = [
    { key: 'price', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.ITEM_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
exports.SALE_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.SALE_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=user.store.config.js.map