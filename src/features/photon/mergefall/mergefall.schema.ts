import { z } from 'zod';

export const createMergefallCommandSchema = z.object({
  userId: z.string().min(1),
});

export type CreateMergefallCommand = z.infer<typeof createMergefallCommandSchema>;

export const submitMergefallScoreRequestSchema = z.object({
  body: z.object({
    tier: z.enum([
      'TIER_2',
      'TIER_3',
      'TIER_4',
      'TIER_5',
      'TIER_6',
      'TIER_7',
      'TIER_8',
      'TIER_9',
      'TIER_10',
    ]),
  }),
});

export const submitMergefallScoreCommandSchema = z.object({
  userId: z.string().min(1),
  mergefallId: z.string().min(1),
  tier: z.enum([
    'TIER_2',
    'TIER_3',
    'TIER_4',
    'TIER_5',
    'TIER_6',
    'TIER_7',
    'TIER_8',
    'TIER_9',
    'TIER_10',
  ]),
});

export type SubmitMergefallScoreCommand = z.infer<typeof submitMergefallScoreCommandSchema>;

export const finishMergefallCommandSchema = z.object({
  mergefallId: z.string().min(1),
  userId: z.string().min(1),
});

export type FinishMergefallCommand = z.infer<typeof finishMergefallCommandSchema>;
