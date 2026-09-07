import { z } from 'zod';
import { Platform } from '@prisma/client';
import { surumAyristirilabilir, SURUM_HATASI } from './semver';

export const platformSchema = z.nativeEnum(Platform);

export const createAppInfoRequestSchema = z.object({
  body: z.object({
    platform: platformSchema,
    minVersion: z
      .string()
      .min(1, 'minVersion is required')
      .refine(surumAyristirilabilir, { message: `minVersion ${SURUM_HATASI}` }),
    currentVersion: z
      .string()
      .min(1, 'currentVersion is required')
      .refine(surumAyristirilabilir, { message: `currentVersion ${SURUM_HATASI}` }),
  }),
});

export const createAppInfoCommandSchema = z.object({
  platform: platformSchema,
  minVersion: z
    .string()
    .min(1, 'minVersion is required')
    .refine(surumAyristirilabilir, { message: `minVersion ${SURUM_HATASI}` }),
  currentVersion: z
    .string()
    .min(1, 'currentVersion is required')
    .refine(surumAyristirilabilir, { message: `currentVersion ${SURUM_HATASI}` }),
});

export const updateAppInfoRequestSchema = z.object({
  params: z.object({
    platform: platformSchema,
  }),
  body: z.object({
    minVersion: z
      .string()
      .min(1, 'minVersion is required')
      .refine(surumAyristirilabilir, { message: `minVersion ${SURUM_HATASI}` })
      .optional(),
    currentVersion: z
      .string()
      .min(1, 'currentVersion is required')
      .refine(surumAyristirilabilir, { message: `currentVersion ${SURUM_HATASI}` })
      .optional(),
  }),
});

export const updateAppInfoCommandSchema = z.object({
  platform: platformSchema,
  minVersion: z
    .string()
    .min(1, 'minVersion is required')
    .refine(surumAyristirilabilir, { message: `minVersion ${SURUM_HATASI}` })
    .optional(),
  currentVersion: z
    .string()
    .min(1, 'currentVersion is required')
    .refine(surumAyristirilabilir, { message: `currentVersion ${SURUM_HATASI}` })
    .optional(),
});

export const getAppInfoByPlatformRequestSchema = z.object({
  params: z.object({
    platform: platformSchema,
  }),
});
