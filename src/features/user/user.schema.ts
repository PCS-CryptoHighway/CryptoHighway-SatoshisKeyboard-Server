import { z } from 'zod';

/** Kullanıcı oluşturma isteği/komutu şemaları. */
export const createUserSchema = z.object({
  body: z.object({
    username: z
      .string()
      .min(3, 'Username must be at least 3 characters')
      .max(30, 'Username must be at most 30 characters')
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_.]*$/,
        'Username must start with a letter and can only contain letters, numbers, underscores, and dots',
      ),
    platform: z.enum(['IOS', 'ANDROID', 'WEB'], {
      required_error: 'platform is required',
      invalid_type_error: 'Invalid platform value',
    }),
    avatarUrl: z.string().url().optional(),
    name: z.string().optional(),
  }),
});

export const createUserCommandSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  provider: z.string(),
  identities: z.record(z.string(), z.array(z.string())),
  platform: z.enum(['IOS', 'ANDROID', 'WEB'], {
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
  status: z.enum(['ACTIVE', 'INACTIVE']),
  isVerified: z.boolean(),
  name: z.string().optional(),
  birthDate: z.date(),
});

/** Kullanıcı güncelleme isteği/komutu şemaları. */
export const updateUserSchema = z.object({
  body: z
    .object({
      avatarUrl: z.string().url().optional(),
      name: z.string().optional(),
      roles: z.array(z.string()).optional(),
    })
    .strict(),
});

export const updateUserCommandSchema = z.object({
  id: z.string().min(1),
  avatarUrl: z.string().url().optional(),
  name: z.string().optional(),
  roles: z.array(z.string()).optional(),
});

/** E-posta doğrulama/Onay şemaları. */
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
