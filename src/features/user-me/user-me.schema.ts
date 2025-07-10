import { z } from 'zod';

export const createUserSchema = z.object({
  body: z.object({
    platform: z.enum(['IOS', 'ANDROID'], {
      required_error: 'platform is required',
      invalid_type_error: 'Invalid platform value',
    }),
    username: z
      .string()
      .min(3, 'Username must be at least 3 characters')
      .max(30, 'Username must be at most 30 characters')
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_.]*$/,
        'Username must start with a letter and can only contain letters, numbers, underscores, and dots',
      ),
    avatarUrl: z.string().url().optional(),
  }),
});

export const createUserCommandSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  provider: z.enum(['GOOGLE', 'FACEBOOK', 'EMAIL']),
  platform: z.enum(['IOS', 'ANDROID'], {
    required_error: 'platform is required',
    invalid_type_error: 'Invalid platform value',
  }),
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must be at most 30 characters')
    .regex(
      /^[a-zA-Z][a-zA-Z0-9_.]*$/,
      'Username must start with a letter and can only contain letters, numbers, underscores, and dots',
    ),
  avatarUrl: z.string().url().optional(),
  isVerified: z.boolean(), // Bu alan serviste oluşturulup burada set edilecek
});

export const updateUserSchema = z.object({
  body: z.object({
    avatarUrl: z.string().url().optional(),
  }),
});

export const updateUserCommandSchema = z.object({
  id: z.string().min(1),
  avatarUrl: z.string().url().optional(),
});

export const verificationRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

export const confirmationRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
    code: z.string().length(6),
  }),
});
