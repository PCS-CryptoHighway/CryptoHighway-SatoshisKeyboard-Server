"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyLeaderboardScorePayloadSchema = void 0;
const library_1 = require("@prisma/client/runtime/library");
const zod_1 = __importDefault(require("zod"));
const GameScoreDetails = zod_1.default.object({
    kind: zod_1.default.literal('GAME_SCORE'),
    gameId: zod_1.default.string(),
    score: zod_1.default.number().positive('Score pozitif olmalı'),
});
const PositionPnlDetails = zod_1.default.object({
    kind: zod_1.default.literal('POSITION_PNL'),
    positionMode: zod_1.default.enum(['MARKET', 'CRYPTO_MARKET']),
    pnl: zod_1.default.instanceof(library_1.Decimal),
    margin: zod_1.default.instanceof(library_1.Decimal),
});
const GameMatchDetails = zod_1.default.object({
    kind: zod_1.default.literal('GAME_MATCH'),
    gameId: zod_1.default.string(),
    didWin: zod_1.default.boolean(),
});
exports.applyLeaderboardScorePayloadSchema = zod_1.default.object({
    userId: zod_1.default.string().min(1, 'Geçerli bir userId olmalı'),
    businessTimestamp: zod_1.default.string().datetime('Geçerli bir ISO datetime olmalı'),
    details: zod_1.default.discriminatedUnion('kind', [GameScoreDetails, PositionPnlDetails, GameMatchDetails]),
});
//# sourceMappingURL=leaderboard.score.schema.js.map