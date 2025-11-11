"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NOTIFICATION_DELIVERY_CURSOR_DEFAULTS = exports.NOTIFICATION_DELIVERY_SORT_CFG = void 0;
exports.NOTIFICATION_DELIVERY_SORT_CFG = [
    {
        key: 'sentAt',
        type: 'date',
        allowCursor: true,
        defaultDir: 'desc',
    },
    {
        key: 'createdAt',
        type: 'date',
        allowCursor: true,
        defaultDir: 'desc',
    },
    {
        key: 'id',
        type: 'string',
        allowCursor: true,
        defaultDir: 'desc',
    },
];
exports.NOTIFICATION_DELIVERY_CURSOR_DEFAULTS = [
    { key: 'sentAt', dir: 'desc' },
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=delivery.config.js.map