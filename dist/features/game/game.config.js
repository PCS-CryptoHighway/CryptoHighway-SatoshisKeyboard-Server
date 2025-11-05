"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GAME_CURSOR_DEFAULTS = exports.GAME_SORT_CFG = void 0;
exports.GAME_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.GAME_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=game.config.js.map