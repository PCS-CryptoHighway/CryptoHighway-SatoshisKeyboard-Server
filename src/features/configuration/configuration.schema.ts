import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';
import { Currency } from '@prisma/client';

/** Karavan rotasyonu yapılandırma şemaları. */
export const rotationConfigSchema = z.object({
  DAILY: z.object({ startHour: z.number(), durationDays: z.literal(1) }),
  WEEKLY: z.object({ startHour: z.number(), durationDays: z.literal(7) }),
});

const boundValueSchema = z.union([z.number().positive(), z.literal('infinite')]);

const currencyBoundsSchema = z
  .object({
    min: boundValueSchema.optional(),
    max: boundValueSchema.optional(),
  })
  .refine(
    v => {
      if (typeof v.min === 'number' && typeof v.max === 'number') {
        return v.min <= v.max;
      }
      return true;
    },
    { message: 'For a currency, if both min and max are numbers, min must be ≤ max' },
  );

const exchangeOfferBoundsSchema = z.record(z.nativeEnum(Currency), currencyBoundsSchema);

export const exchangeOfferConfigSchema = z.object({
  maxOpenPerUser: z.number().int().positive(),
  bounds: exchangeOfferBoundsSchema.optional(),
});

export const configSchemas: Record<string, z.ZodTypeAny> = {
  'caravan.rotation': rotationConfigSchema,
  'exchange.offer': exchangeOfferConfigSchema,
};

export const createConfigurationRequestSchema = z.object({
  body: z.object({
    key: z.string().min(1, 'Configuration key is required'),
    data: z.any(),
  }),
});

export const createConfigurationCommandSchema = z.object({
  key: z.string().min(1, 'Configuration key is required'),
  data: z.any(),
});

export const updateConfigurationRequestSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'Configuration id is required'),
  }),
  body: z.object({
    data: z.any().optional(),
  }),
});

export const updateConfigurationCommandSchema = z.object({
  id: z.string().min(1, 'Configuration key is required'),
  data: z.any().optional(),
});

export const deleteConfigurationRequestSchema = idParamSchema;
export const getConfigurationRequestSchema = idParamSchema;
