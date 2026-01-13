import z from 'zod';
import { MIN_CLAIM_COMBO } from './lfa.config';

export const lfaClaimSchema = z.object({
  body: z
    .object({
      combo: z.number().int().min(MIN_CLAIM_COMBO, `Combo must be at least ${MIN_CLAIM_COMBO}`),
    })
    .strict(),
});

export const lfaClaimCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    combo: z.number().int().min(MIN_CLAIM_COMBO, `Combo must be at least ${MIN_CLAIM_COMBO}`),
  })
  .strict();

// Overload submit - combo sayısını gönderir (leaderboard için)
export const lfaSubmitScoreSchema = z.object({
  body: z
    .object({
      combo: z.number().int().min(1, 'Combo must be at least 1'),
    })
    .strict(),
});

export const lfaSubmitScoreCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    combo: z.number().int().min(1, 'Combo must be at least 1'),
  })
  .strict();

export type LfaSubmitScoreCommand = z.infer<typeof lfaSubmitScoreCommandSchema>;

