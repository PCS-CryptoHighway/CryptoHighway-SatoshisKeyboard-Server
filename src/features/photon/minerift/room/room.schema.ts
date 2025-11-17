import { z } from 'zod';

// --- Create Room ---
export const createRoomRequestSchema = z.object({
  body: z.object({
    gameId: z.string().min(1, 'Game ID is required'),
    photonRoomId: z.string().min(1, 'Photon Room ID is required'),
    items: z.array(z.string()),
  }),
});

export const createRoomCommandSchema = z.object({
  gameId: z.string().min(1, 'Game ID is required'),
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  hostId: z.string().min(1, 'Host ID is required'),
  items: z.array(z.string()),
});

// --- Join Room ---
export const joinRoomRequestSchema = z.object({
  body: z.object({
    items: z.array(z.string()),
  }),
  params: z.object({
    id: z.string().min(1, 'Room ID is required'),
  }),
});

export const joinRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
  items: z.array(z.string()),
});

// --- Leave Room ---
export const leaveRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

// --- Cancel Room ---
export const cancelRoomCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

export const changeHostCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  newHostUserId: z.string().min(1, 'New Host User ID is required'),
});

export const startGameCommandSchema = z.object({
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

export const submitScoreRequestSchema = z.object({
  body: z.object({
    score: z.string().min(1, 'Score is required'),
  }),
});

export const submitScoreCommandSchema = z.object({
  score: z.string().min(1, 'Score is required'),
  photonRoomId: z.string().min(1, 'Photon Room ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});
