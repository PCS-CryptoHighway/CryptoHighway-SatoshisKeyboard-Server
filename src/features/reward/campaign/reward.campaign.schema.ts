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
          taskParams: z.record(z.string(), jsonSchema.optional()).optional(),
        }),
      )
      .optional(),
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
        taskParams: z.record(z.string(), jsonSchema.optional()).optional(),
      }),
    )
    .optional(),
});


