import z from 'zod';

export const addFriendRequestSchema = z.object({
  body: z.object({
    username: z.string(),
  }),
});

export const addFriendRequestCommandSchema = z.object({
  username: z.string(),
  requesterId: z.string(),
});
