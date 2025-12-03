"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REWARD_CAMPAIGN_CURSOR_DEFAULTS = exports.REWARD_CAMPAIGN_SORT_CFG = void 0;
exports.REWARD_CAMPAIGN_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.REWARD_CAMPAIGN_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=reward.campaign.config.js.map