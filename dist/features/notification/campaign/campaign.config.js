"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS = exports.NOTIFICATION_CAMPAIGN_RUN_SORT_CFG = exports.NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS = exports.NOTIFICATION_CAMPAIGN_SORT_CFG = void 0;
exports.NOTIFICATION_CAMPAIGN_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
exports.NOTIFICATION_CAMPAIGN_RUN_SORT_CFG = [
    { key: 'plannedAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS = [
    { key: 'plannedAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=campaign.config.js.map