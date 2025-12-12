import z from 'zod';

export const lfaClaimSchema = z
  .object({
    body: z
      .object({
        combo: z.number().int().min(1, 'Combo must be greater than 0'),
      })
      .strict(),
  })
  .strict();

export const lfaClaimCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    combo: z.number().int().min(1, 'Combo must be greater than 0'),
  })
  .strict();
