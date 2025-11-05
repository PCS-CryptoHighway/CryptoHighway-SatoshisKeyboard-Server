"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.changeHostCommandSchema = exports.cancelRoomCommandSchema = exports.leaveRoomCommandSchema = exports.joinRoomCommandSchema = exports.joinRoomRequestSchema = exports.createRoomCommandSchema = exports.createRoomRequestSchema = void 0;
const zod_1 = require("zod");
// --- Create Room ---
exports.createRoomRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        gameId: zod_1.z.string().min(1, 'Game ID is required'),
        photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
        items: zod_1.z.array(zod_1.z.string()),
    }),
});
exports.createRoomCommandSchema = zod_1.z.object({
    gameId: zod_1.z.string().min(1, 'Game ID is required'),
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    hostId: zod_1.z.string().min(1, 'Host ID is required'),
    items: zod_1.z.array(zod_1.z.string()),
});
// --- Join Room ---
exports.joinRoomRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        items: zod_1.z.array(zod_1.z.string()),
    }),
    params: zod_1.z.object({
        id: zod_1.z.string().min(1, 'Room ID is required'),
    }),
});
exports.joinRoomCommandSchema = zod_1.z.object({
    photonRoomId: zod_1.z.string().min(1, 'Photon Room ID is required'),
    userId: zod_1.z.string().min(1, 'User ID is required'),
    items: zod_1.z.array(zod_1.z.string()),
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
//# sourceMappingURL=room.schema.js.map