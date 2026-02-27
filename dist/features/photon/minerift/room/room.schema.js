"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mineCommandSchema = exports.mineRequestSchema = exports.submitScoreCommandSchema = exports.submitScoreRequestSchema = exports.startGameCommandSchema = exports.changeHostCommandSchema = exports.cancelRoomCommandSchema = exports.leaveRoomCommandSchema = exports.joinRoomCommandSchema = exports.joinRoomRequestSchema = exports.createRoomCommandSchema = exports.createRoomRequestSchema = void 0;
const zod_1 = require("zod");
// --- Create Room ---
exports.createRoomRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
        items: zod_1.z.array(zod_1.z.string()),
        actorNumber: zod_1.z.number().positive(),
    }),
});
exports.createRoomCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    hostId: zod_1.z.string().min(1, 'Host ID is required'),
    items: zod_1.z.array(zod_1.z.string()),
    actorNumber: zod_1.z.number().positive(),
});
// --- Join Room ---
exports.joinRoomRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        items: zod_1.z.array(zod_1.z.string()),
        actorNumber: zod_1.z.number().positive(),
    }),
    params: zod_1.z.object({
        id: zod_1.z.string().min(1, 'Room ID is required'),
    }),
});
exports.joinRoomCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    userId: zod_1.z.string().min(1, 'User ID is required'),
    items: zod_1.z.array(zod_1.z.string()),
    actorNumber: zod_1.z.number().positive(),
});
// --- Leave Room ---
exports.leaveRoomCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    userId: zod_1.z.string().min(1, 'User ID is required'),
});
// --- Cancel Room ---
exports.cancelRoomCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    userId: zod_1.z.string().min(1, 'User ID is required'),
});
exports.changeHostCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    newHostUserId: zod_1.z.string().min(1, 'New Host User ID is required'),
});
exports.startGameCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    userId: zod_1.z.string().min(1, 'User ID is required'),
});
exports.submitScoreRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        score: zod_1.z.number().positive(),
        players: zod_1.z
            .array(zod_1.z.object({
            userId: zod_1.z.string().min(1, 'User ID is required'),
            personalScore: zod_1.z.number().nonnegative(),
        }))
            .min(1, 'At least one player score is required'),
    }),
});
exports.submitScoreCommandSchema = zod_1.z.object({
    score: zod_1.z.number().positive(),
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    userId: zod_1.z.string().min(1, 'User ID is required'),
    players: zod_1.z
        .array(zod_1.z.object({
        userId: zod_1.z.string().min(1, 'User ID is required'),
        personalScore: zod_1.z.number().nonnegative(),
    }))
        .min(1, 'At least one player score is required'),
});
exports.mineRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        tier: zod_1.z.enum(['TIER_1', 'TIER_2', 'TIER_3']),
        usdMultiplier: zod_1.z.number().positive().default(1),
        dimension: zod_1.z.union([zod_1.z.literal(1), zod_1.z.literal(2)]).default(1),
    }),
});
exports.mineCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    tier: zod_1.z.enum(['TIER_1', 'TIER_2', 'TIER_3']),
    userId: zod_1.z.string().min(1, 'User ID is required'),
    usdMultiplier: zod_1.z.number().positive().default(1),
    dimension: zod_1.z.union([zod_1.z.literal(1), zod_1.z.literal(2)]).default(1),
});
//# sourceMappingURL=room.schema.js.map