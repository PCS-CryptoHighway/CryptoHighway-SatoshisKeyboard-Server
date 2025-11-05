"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS = exports.CARAVAN_ROTATION_CURRENT_SORT_CFG = void 0;
exports.CARAVAN_ROTATION_CURRENT_SORT_CFG = [
    { key: 'StoreProduct.fiatAmount', type: 'string', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS = [
    { key: 'StoreProduct.fiatAmount', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=caravan.rotation.config.js.map