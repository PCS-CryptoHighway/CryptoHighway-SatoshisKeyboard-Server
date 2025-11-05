"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CARAVAN_ITEM_CURSOR_DEFAULTS = exports.CARAVAN_ITEM_SORT_CFG = void 0;
exports.CARAVAN_ITEM_SORT_CFG = [
    { key: 'createdAt', type: 'string', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.CARAVAN_ITEM_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=caravan.item.config.js.map