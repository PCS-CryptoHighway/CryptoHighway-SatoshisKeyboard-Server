"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.finishMatchAndSubmitScoreCommandSchema = exports.finishMatchAndSubmitScoreRequestSchema = exports.createMatchCommandSchema = exports.createMatchRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createMatchRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        roomId: zod_1.default.string().min(1, 'Room ID is required'),
    }),
});
exports.createMatchCommandSchema = zod_1.default.object({
    roomId: zod_1.default.string().min(1, 'Room ID is required'),
    hostId: zod_1.default.string().min(1, 'Host ID is required'),
});
exports.finishMatchAndSubmitScoreRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        score: zod_1.default.string().min(1, 'Score is required'),
        reward: zod_1.default.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'reward must be a positive number',
        }),
    }),
    params: zod_1.default.object({
        id: zod_1.default.string().min(1, 'Match ID is required'),
    }),
});
exports.finishMatchAndSubmitScoreCommandSchema = zod_1.default.object({
    score: zod_1.default.string().min(1, 'Score is required'),
    reward: zod_1.default.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'reward must be a positive number',
    }),
    matchId: zod_1.default.string().min(1, 'Match ID is required'),
    hostId: zod_1.default.string().min(1, 'Host ID is required'),
});
//# sourceMappingURL=match.schema.js.map