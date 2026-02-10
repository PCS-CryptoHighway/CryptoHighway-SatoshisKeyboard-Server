import { z } from 'zod';

export const RefineItemBodySchema = z
  .object({
    userItemId: z.string().uuid(),
    useCopyItem: z.boolean().optional().default(false),
    copyItemUserItemId: z.string().uuid().optional(),
    /** Number of Refinement Boost Scrolls to use (0-5, adds +5% chance each) */
    boostItemCount: z.number().int().min(0).max(5).optional().default(0),
  })
  .refine(
    data => {
      if (data.useCopyItem && !data.copyItemUserItemId) {
        return false;
      }
      return true;
    },
    {
      message: 'copyItemUserItemId is required when useCopyItem is true',
      path: ['copyItemUserItemId'],
    },
  );

export const RefineItemRequestSchema = z.object({
  body: RefineItemBodySchema,
});

export type RefineItemDto = z.infer<typeof RefineItemBodySchema>;
