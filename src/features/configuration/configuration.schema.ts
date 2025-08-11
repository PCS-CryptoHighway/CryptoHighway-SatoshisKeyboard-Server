import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

export const rotationConfigSchema = z.object({
  DAILY: z.object({ startHour: z.number(), durationDays: z.literal(1) }),
  WEEKLY: z.object({ startHour: z.number(), durationDays: z.literal(7) }),
});

export const configSchemas: Record<string, z.ZodTypeAny> = {
  'caravan.rotation': rotationConfigSchema,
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
