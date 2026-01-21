import z from 'zod';
import { MIN_CLAIM_COMBO } from './lfa3.config';

export const lfa3ClaimSchema = z.object({
  body: z
    .object({
      combo: z.number().int().min(MIN_CLAIM_COMBO, `Combo must be at least ${MIN_CLAIM_COMBO}`),
    })
    .strict(),
});

export const lfa3ClaimCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    combo: z.number().int().min(MIN_CLAIM_COMBO, `Combo must be at least ${MIN_CLAIM_COMBO}`),
  })
  .strict();

// Overload submit - combo sayısını gönderir (leaderboard için)
export const lfa3SubmitScoreSchema = z.object({
  body: z
    .object({
      combo: z.number().int().min(1, 'Combo must be at least 1'),
    })
    .strict(),
});

export const lfa3SubmitScoreCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    combo: z.number().int().min(1, 'Combo must be at least 1'),
  })
  .strict();

export type Lfa3SubmitScoreCommand = z.infer<typeof lfa3SubmitScoreCommandSchema>;
