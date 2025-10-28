import z from 'zod';

const GameScoreDetails = z.object({
  kind: z.literal('GAME_SCORE'),
  gameId: z.string(),
  score: z.number().positive('Score pozitif olmalı'),
});

const PositionPnlDetails = z.object({
  kind: z.literal('POSITION_PNL'),
  positionMode: z.enum(['MARKET', 'CRYPTO_MARKET']),
  pnl: z.number(),
  margin: z.number().positive('Margin pozitif olmalı'),
});

const GameMatchDetails = z.object({
  kind: z.literal('GAME_MATCH'),
  gameId: z.string(),
  didWin: z.boolean(),
});

export const applyLeaderboardScorePayloadSchema = z.object({
  userId: z.string().uuid('Geçerli bir userId olmalı'),
  businessTimestamp: z.string().datetime('Geçerli bir ISO datetime olmalı'),
  details: z.discriminatedUnion('kind', [GameScoreDetails, PositionPnlDetails, GameMatchDetails]),
});

export type Details = z.infer<typeof applyLeaderboardScorePayloadSchema>['details'];
