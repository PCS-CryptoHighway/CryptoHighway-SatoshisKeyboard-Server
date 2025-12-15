"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STORE_ITEM_CURSOR_DEFAULTS = exports.STORE_ITEM_SORT_CFG = void 0;
exports.STORE_ITEM_SORT_CFG = [
    { key: 'price', type: 'number', allowCursor: true, defaultDir: 'asc' },
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.STORE_ITEM_CURSOR_DEFAULTS = [{ key: 'id', dir: 'asc' }];
//# sourceMappingURL=store.item.config.js.map