"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROOM_CURSOR_DEFAULTS = exports.ROOM_SORT_CFG = void 0;
exports.ROOM_SORT_CFG = [
    { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
    { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];
exports.ROOM_CURSOR_DEFAULTS = [
    { key: 'createdAt', dir: 'desc' },
    { key: 'id', dir: 'desc' },
];
//# sourceMappingURL=room.config.js.map