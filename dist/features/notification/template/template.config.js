"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS = exports.NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG = exports.NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS = exports.NOTIFICATION_TEMPLATE_SORT_CFG = void 0;
exports.NOTIFICATION_TEMPLATE_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
exports.NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG = [
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS = [
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=template.config.js.map