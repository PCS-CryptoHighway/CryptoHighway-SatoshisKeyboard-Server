"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TIER_BASE_REWARD_USD = exports.ROOM_CURSOR_DEFAULTS = exports.ROOM_SORT_CFG = void 0;
const library_1 = require("@prisma/client/runtime/library");
exports.ROOM_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.ROOM_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
exports.TIER_BASE_REWARD_USD = {
    TIER_1: new library_1.Decimal(1), // örnek
    TIER_2: new library_1.Decimal(2),
    TIER_3: new library_1.Decimal(5),
};
//# sourceMappingURL=room.config.js.map