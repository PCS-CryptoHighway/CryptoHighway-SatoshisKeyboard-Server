import { Decimal } from '@prisma/client/runtime/library';
import z from 'zod';

const GameScoreDetails = z.object({
  kind: z.literal('GAME_SCORE'),
  gameId: z.string(),
  score: z.number().positive('Score pozitif olmalı'),
});

const PositionPnlDetails = z.object({
  kind: z.literal('POSITION_PNL'),
  positionMode: z.enum(['MARKET', 'CRYPTO_MARKET']),
  pnl: z.instanceof(Decimal),
  margin: z.instanceof(Decimal),
});

const GameMatchDetails = z.object({
  kind: z.literal('GAME_MATCH'),
  gameId: z.string(),
  didWin: z.boolean(),
});

export const applyLeaderboardScorePayloadSchema = z.object({
  userId: z.string().min(1, 'Geçerli bir userId olmalı'),
  businessTimestamp: z.string().datetime('Geçerli bir ISO datetime olmalı'),
  details: z.discriminatedUnion('kind', [GameScoreDetails, PositionPnlDetails, GameMatchDetails]),
});

export type Details = z.infer<typeof applyLeaderboardScorePayloadSchema>['details'];
