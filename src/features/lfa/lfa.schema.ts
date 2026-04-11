import z from 'zod';

export const lfaClaimSchema = z.object({
  body: z
    .object({
      combo: z.number().int().min(1, 'Combo must be greater than 0'),
    })
    .strict(),
});

export const lfaClaimCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    combo: z.number().int().min(1, 'Combo must be greater than 0'),
  })
  .strict();

export const lfaStartOnegetsuSchema = z.object({
  body: z.object({}).strict(),
});

export const lfaStartOnegetsuCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
  })
  .strict();

export const lfaSubmitScoreSchema = z.object({
  body: z
    .object({
      score: z.number().int().min(0, 'Score must be a non-negative integer'),
      mr: z.number().min(0, 'MR must be a non-negative integer'),
    })
    .strict(),
});

export const lfaSubmitScoreCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    score: z.number().int().min(0, 'Score must be a non-negative integer'),
    mr: z.number().min(0, 'MR must be a non-negative integer'),
  })
  .strict();

export type LfaSubmitScoreCommand = z.infer<typeof lfaSubmitScoreCommandSchema>;
