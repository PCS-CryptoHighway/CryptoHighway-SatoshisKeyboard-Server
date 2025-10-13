import z from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { RoomStatus } from '@prisma/client';

export const createRoomRequestSchema = z.object({
  body: z.object({
    gameId: z.string(),
    photonRoomId: z.string(),
    hostId: z.string(),
  }),
});

export const createRoomCommandSchema = z.object({
  gameId: z.string(),
  photonRoomId: z.string(),
  hostId: z.string(),
});

export const updateRoomRequestSchema = z.object({
  body: z.object({
    status: z.nativeEnum(RoomStatus),
  }),
  params: idParamSchema.shape.params,
});
