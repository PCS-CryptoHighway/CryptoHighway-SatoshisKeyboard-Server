import { z } from 'zod';

export const showcaseRequestSchema = z.object({
  body: z
    .object({
      itemIds: z.array(z.string()),
    })
    .strict(),
});
