"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.POSITION_CURSOR_DEFAULTS = exports.POSITION_SORT_CFG = void 0;
exports.POSITION_SORT_CFG = [
    { key: 'openedAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.POSITION_CURSOR_DEFAULTS = [
    { key: 'openedAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=position.config.js.map