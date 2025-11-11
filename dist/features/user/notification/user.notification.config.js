"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.USER_NOTIFICATION_CURSOR_DEFAULTS = exports.USER_NOTIFICATION_SORT_CFG = void 0;
exports.USER_NOTIFICATION_SORT_CFG = [
    { key: 'sentAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.USER_NOTIFICATION_CURSOR_DEFAULTS = [
    { key: 'sentAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=user.notification.config.js.map