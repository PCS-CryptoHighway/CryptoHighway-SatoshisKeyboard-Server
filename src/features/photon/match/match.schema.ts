import z from 'zod';

export const createMatchRequestSchema = z.object({
  body: z.object({
    roomId: z.string().min(1, 'Room ID is required'),
  }),
});

export const createMatchCommandSchema = z.object({
  roomId: z.string().min(1, 'Room ID is required'),
  hostId: z.string().min(1, 'Host ID is required'),
});

export const finishMatchAndSubmitScoreRequestSchema = z.object({
  body: z.object({
    score: z.string().min(1, 'Score is required'),
    reward: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'reward must be a positive number',
    }),
  }),
  params: z.object({
    id: z.string().min(1, 'Match ID is required'),
  }),
});

export const finishMatchAndSubmitScoreCommandSchema = z.object({
  score: z.string().min(1, 'Score is required'),
  reward: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'reward must be a positive number',
  }),
  matchId: z.string().min(1, 'Match ID is required'),
  hostId: z.string().min(1, 'Host ID is required'),
});
