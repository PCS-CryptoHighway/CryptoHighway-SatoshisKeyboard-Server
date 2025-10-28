import {
  LeaderboardSourceType,
  LeaderboardStrategy,
  PositionMode,
  RewardToken,
} from '@prisma/client';
import z from 'zod';

export const createLeaderboardConfigRequestSchema = z.object({
  body: z.object({
    name: z.string(),
    strategy: z.nativeEnum(LeaderboardStrategy),
    rewardToken: z.nativeEnum(RewardToken),
    sourceType: z.nativeEnum(LeaderboardSourceType),
    gameId: z.string().uuid().optional(),
    positionMode: z.nativeEnum(PositionMode).optional(),
  }),
});

export const createLeaderboardConfigCommandSchema = createLeaderboardConfigRequestSchema.shape.body;

export const updateLeaderboardConfigRequestSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    strategy: z.nativeEnum(LeaderboardStrategy).optional(),
    rewardToken: z.nativeEnum(RewardToken).optional(),
    sourceType: z.nativeEnum(LeaderboardSourceType).optional(),
    gameId: z.string().uuid().optional(),
    positionMode: z.nativeEnum(PositionMode).optional(),
  }),
});

export const updateLeaderboardConfigCommandSchema = z.object({
  id: z.string().uuid(),
  data: updateLeaderboardConfigRequestSchema.shape.body,
});
