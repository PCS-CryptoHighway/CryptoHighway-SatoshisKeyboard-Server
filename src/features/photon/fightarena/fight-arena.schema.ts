import z from 'zod';

export const createFightArenaRequestSchema = z.object({
  body: z.object({
    symbol: z.string().min(1),
    actorNumber: z.number().min(0),
  }),
});

export const createFightArenaCommandSchema = z.object({
  symbol: z.string().min(1),
  hostId: z.string().min(1),
  actorNumber: z.number().min(0),
});

export const joinFightArenaRequestSchema = z.object({
  body: z.object({
    actorNumber: z.number().min(0),
  }),
});

export const joinFightArenaCommandSchema = z.object({
  actorNumber: z.number().min(0),
  userId: z.string().min(1),
  fightArenaId: z.string().min(1),
});

export const quitFightArenaCommandSchema = z.object({
  userId: z.string().min(1),
  fightArenaId: z.string().min(1),
});

export const readyToStartParticipantCommandSchema = z.object({
  userId: z.string().min(1),
  fightArenaId: z.string().min(1),
});

export const runFightArenaCommandSchema = z.object({
  fightArenaId: z.string().min(1),
  userId: z.string().min(1),
});

export const completeFightArenaRequestSchema = z.object({
  body: z.object({
    winnerId: z.string().min(1),
  }),
});

export const completeFightArenaCommandSchema = z.object({
  fightArenaId: z.string().min(1),
  winnerId: z.string().min(1),
  hostId: z.string().min(1),
});

export const cancelFightArenaCommandSchema = z.object({
  fightArenaId: z.string().min(1),
  hostId: z.string().min(1),
});
