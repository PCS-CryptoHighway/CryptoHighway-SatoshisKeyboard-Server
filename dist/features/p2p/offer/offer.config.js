"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.P2POFFER_CURSOR_DEFAULTS = exports.P2POFFER_SORT_CFG = void 0;
exports.P2POFFER_SORT_CFG = [
    { key: 'unitPrice', type: 'number', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.P2POFFER_CURSOR_DEFAULTS = [
    { key: 'unitPrice', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=offer.config.js.map