import z from 'zod';

export const createFriendRequestSchema = z.object({
  body: z.object({
    username: z.string(),
  }),
});

export const createFriendRequestCommandSchema = z.object({
  username: z.string(),
  requesterId: z.string(),
});
