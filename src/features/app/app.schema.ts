import { z } from 'zod';
import { Platform } from '@prisma/client';

export const platformSchema = z.nativeEnum(Platform);

export const createAppInfoRequestSchema = z.object({
  body: z.object({
    platform: platformSchema,
    minVersion: z.string().min(1, 'minVersion is required'),
    currentVersion: z.string().min(1, 'currentVersion is required'),
  }),
});

export const createAppInfoCommandSchema = z.object({
  platform: platformSchema,
  minVersion: z.string().min(1, 'minVersion is required'),
  currentVersion: z.string().min(1, 'currentVersion is required'),
});

export const updateAppInfoRequestSchema = z.object({
  params: z.object({
    platform: platformSchema,
  }),
  body: z.object({
    minVersion: z.string().min(1, 'minVersion is required').optional(),
    currentVersion: z.string().min(1, 'currentVersion is required').optional(),
  }),
});

export const updateAppInfoCommandSchema = z.object({
  platform: platformSchema,
  minVersion: z.string().min(1, 'minVersion is required').optional(),
  currentVersion: z.string().min(1, 'currentVersion is required').optional(),
});

export const getAppInfoByPlatformRequestSchema = z.object({
  params: z.object({
    platform: platformSchema,
  }),
});
