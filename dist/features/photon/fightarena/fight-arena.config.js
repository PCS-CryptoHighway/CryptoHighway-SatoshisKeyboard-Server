"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FIGHT_ARENA_CURSOR_DEFAULTS = exports.FIGHT_ARENA_SORT_CFG = exports.FIGHT_ARENA_USD_REWARD = void 0;
const library_1 = require("@prisma/client/runtime/library");
exports.FIGHT_ARENA_USD_REWARD = new library_1.Decimal(100);
exports.FIGHT_ARENA_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.FIGHT_ARENA_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=fight-arena.config.js.map