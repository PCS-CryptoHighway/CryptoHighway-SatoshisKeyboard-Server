import z from 'zod';
import { PushPlatform } from '@prisma/client';
import { localeSchema, timezoneSchema } from '../../../utils/time';

export const createDeviceTokenSchema = z.object({
  body: z.object({
    token: z.string().min(1, 'Token is required'),
    platform: z.nativeEnum(PushPlatform),
    locale: localeSchema,
    timezone: timezoneSchema,
    appVersion: z.string().optional(),
  }),
});

export const createDeviceTokenCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    token: z.string().min(1, 'Token is required'),
    platform: z.nativeEnum(PushPlatform),
    locale: localeSchema,
    timezone: timezoneSchema,
    appVersion: z.string().optional(),
  })
  .strict();
