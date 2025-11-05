"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.USER_ITEM_CURSOR_DEFAULTS = exports.USER_ITEM_SORT_CFG = void 0;
exports.USER_ITEM_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.USER_ITEM_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=user.item.config.js.map