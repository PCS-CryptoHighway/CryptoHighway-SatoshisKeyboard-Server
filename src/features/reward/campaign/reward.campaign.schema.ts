import { Prisma, RewardCampaignType, RewardTaskType } from '@prisma/client';

import z from 'zod';
import { jsonSchema } from '../../../utils/zod';

/**
 * BUG-AVI 1 (2026-08-09) — REWARD PAYLOAD TEK KANONİK ŞEKİL.
 * Eskiden `jsonSchema.optional()` her şeyi kabul ediyordu; grantReward
 * tanımadığı tipi SESSİZCE atlıyor, amount/quantity karışıklığı yanlış
 * miktar basabiliyordu. Şekil artık kapıda doğrulanır: bilinmeyen tip
 * kampanya YARATILAMAZ (çalışma anında sessiz kayıp yerine açık 400).
 */
export const rewardPayloadItemSchema = z
  .object({
    type: z.enum(['P1X', 'GOLD', 'ITEM']),
    amount: z.coerce.number().positive().optional(),
    quantity: z.coerce.number().int().positive().optional(),
    itemCode: z.string().min(1).optional(),
    level: z.coerce.number().int().min(0).optional(),
  })
  .superRefine((r, ctx) => {
    if (r.type === 'ITEM' && !r.itemCode) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'ITEM reward requires itemCode' });
    }
    if (r.type === 'P1X' && r.amount == null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Virtual $ reward requires amount' });
    }
    if (r.type === 'GOLD' && r.amount == null && r.quantity == null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'GOLD reward requires amount or quantity' });
    }
  });

export const rewardPayloadSchema = z.union([
  rewardPayloadItemSchema,
  z.array(rewardPayloadItemSchema).min(1),
]);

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
          rewards: rewardPayloadSchema.optional(), // New mixed rewards
          taskParams: z.record(z.string(), jsonSchema.optional()).optional(),
        }),
      )
      .optional(),
    maxParticipants: z.number().int().min(1).optional(),
    rewards: rewardPayloadSchema.optional(), // For FIRST_N_USERS instant rewards
    description: z.string().optional(),
    isActive: z.boolean().optional(),
  }),
});

export const updateRewardCampaignRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    isActive: z.boolean().optional(),
    maxParticipants: z.number().int().optional(),
    rewards: rewardPayloadSchema.optional(),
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
        rewards: rewardPayloadSchema.optional(),
        taskParams: z.record(z.string(), jsonSchema.optional()).optional(),
      }),
    )
    .optional(),
  maxParticipants: z.number().int().min(1).optional(),
  rewards: rewardPayloadSchema.optional(),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const updateRewardCampaignCommandSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
  maxParticipants: z.number().int().optional(),
  rewards: rewardPayloadSchema.optional(),
  description: z.string().optional(),
});
