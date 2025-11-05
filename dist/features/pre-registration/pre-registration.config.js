"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRE_REGISTRATION_CURSOR_DEFAULTS = exports.PRE_REGISTRATION_SORT_CFG = void 0;
exports.PRE_REGISTRATION_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.PRE_REGISTRATION_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=pre-registration.config.js.map