import { Prisma, RewardCampaignType, RewardTaskType } from '@prisma/client';
import z from 'zod';
import { jsonSchema } from '../../../utils/zod';

const decimalLike = z
  .union([
    z.number().nonnegative(),
    z.string().regex(/^\d+(\.\d+)?$/),
    z.instanceof(Prisma.Decimal),
  ])
  .transform(v => (v instanceof Prisma.Decimal ? v : new Prisma.Decimal(v)));

export const createRewardCampaignRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'name is required'),
    durationDays: z.number().int().min(1).max(365).optional(),
    type: z.nativeEnum(RewardCampaignType).optional(),
    tasks: z
      .array(
        z.object({
          dayIndex: z.number().int().min(1).optional(),
          taskType: z.nativeEnum(RewardTaskType).optional(),
          rewardUsd: decimalLike.optional(),
          rewards: jsonSchema.optional(), // New mixed rewards
          taskParams: z.record(z.string(), jsonSchema.optional()).optional(),
        }),
      )
      .optional(),
    maxParticipants: z.number().int().min(1).optional(),
    rewards: jsonSchema.optional(), // For FIRST_N_USERS instant rewards
    description: z.string().optional(),
    isActive: z.boolean().optional(),
  }),
});

export const updateRewardCampaignRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    isActive: z.boolean().optional(),
    maxParticipants: z.number().int().optional(),
    rewards: jsonSchema.optional(),
    description: z.string().optional(),
  }),
});

export const createRewardCampaignCommandSchema = z.object({
  name: z.string().min(1),
  durationDays: z.number().int().min(1).max(365).default(30),
  type: z.nativeEnum(RewardCampaignType).default(RewardCampaignType.NEW_USER_DAILY),
  tasks: z
    .array(
      z.object({
        dayIndex: z.number().int().min(1).optional(),
        taskType: z.nativeEnum(RewardTaskType).optional(),
        rewardUsd: decimalLike.optional(),
        rewards: jsonSchema.optional(),
        taskParams: z.record(z.string(), jsonSchema.optional()).optional(),
      }),
    )
    .optional(),
  maxParticipants: z.number().int().min(1).optional(),
  rewards: jsonSchema.optional(),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const updateRewardCampaignCommandSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
  maxParticipants: z.number().int().optional(),
  rewards: jsonSchema.optional(),
  description: z.string().optional(),
});
