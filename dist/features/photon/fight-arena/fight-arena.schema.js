"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelFightArenaCommandSchema = exports.completeFightArenaCommandSchema = exports.completeFightArenaRequestSchema = exports.runFightArenaCommandSchema = exports.readyToStartParticipantCommandSchema = exports.quitFightArenaCommandSchema = exports.joinFightArenaCommandSchema = exports.joinFightArenaRequestSchema = exports.createFightArenaCommandSchema = exports.createFightArenaRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createFightArenaRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        symbol: zod_1.default.string().min(1),
        actorNumber: zod_1.default.number().min(0),
    }),
});
exports.createFightArenaCommandSchema = zod_1.default.object({
    symbol: zod_1.default.string().min(1),
    hostId: zod_1.default.string().min(1),
    actorNumber: zod_1.default.number().min(0),
});
exports.joinFightArenaRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        actorNumber: zod_1.default.number().min(0),
    }),
});
exports.joinFightArenaCommandSchema = zod_1.default.object({
    actorNumber: zod_1.default.number().min(0),
    userId: zod_1.default.string().min(1),
    fightArenaId: zod_1.default.string().min(1),
});
exports.quitFightArenaCommandSchema = zod_1.default.object({
    userId: zod_1.default.string().min(1),
    fightArenaId: zod_1.default.string().min(1),
});
exports.readyToStartParticipantCommandSchema = zod_1.default.object({
    userId: zod_1.default.string().min(1),
    fightArenaId: zod_1.default.string().min(1),
});
exports.runFightArenaCommandSchema = zod_1.default.object({
    fightArenaId: zod_1.default.string().min(1),
    userId: zod_1.default.string().min(1),
});
exports.completeFightArenaRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        winnerId: zod_1.default.string().min(1),
    }),
});
exports.completeFightArenaCommandSchema = zod_1.default.object({
    fightArenaId: zod_1.default.string().min(1),
    winnerId: zod_1.default.string().min(1),
    hostId: zod_1.default.string().min(1),
});
exports.cancelFightArenaCommandSchema = zod_1.default.object({
    fightArenaId: zod_1.default.string().min(1),
    hostId: zod_1.default.string().min(1),
});
//# sourceMappingURL=fight-arena.schema.js.map