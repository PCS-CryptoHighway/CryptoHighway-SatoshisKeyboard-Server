import { z } from 'zod';

export const RefineItemBodySchema = z
  .object({
    userItemId: z.string().uuid(),
    /** ID of the sacrifice item (same item, same level required) */
    sacrificeUserItemId: z.string().uuid().optional(),
    /** Use Copy Scroll instead of sacrifice item (+0 to +9 only, NOT +10 or Paragon) */
    useCopyScroll: z.boolean().optional().default(false),
    /** Number of Boost Scrolls (0-5, +5% chance each) */
    boostItemCount: z.number().int().min(0).max(5).optional().default(0),
  })
  .refine(
    data => data.sacrificeUserItemId || data.useCopyScroll,
    { message: 'Either sacrificeUserItemId or useCopyScroll must be provided', path: ['sacrificeUserItemId'] },
  );

export const RefineItemRequestSchema = z.object({
  body: RefineItemBodySchema,
});

export type RefineItemDto = z.infer<typeof RefineItemBodySchema>;
