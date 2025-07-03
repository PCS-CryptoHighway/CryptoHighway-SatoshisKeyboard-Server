import { z } from 'zod';

export const createUserSchema = z.object({
  body: z.object({
    platform: z.enum(['IOS', 'ANDROID'], {
      required_error: 'platform is required',
      invalid_type_error: 'Invalid platform value',
    }),
  }),
});

export const CreateUserCommandSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  provider: z.enum(['GOOGLE', 'FACEBOOK', 'EMAIL']),
  platform: z.enum(['IOS', 'ANDROID'], {
    required_error: 'platform is required',
    invalid_type_error: 'Invalid platform value',
  }),
});
