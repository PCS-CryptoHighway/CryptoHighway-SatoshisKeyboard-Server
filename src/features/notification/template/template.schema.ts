import z from 'zod';
import { localeSchema } from '../../../utils/time';
import { jsonSchema } from '../../../utils/zod';

export const createNotificationTemplateRequestSchema = z.object({
  body: z.object({
    key: z.string().min(1, 'Key is required'),
    title: z.string().min(1, 'Title is required'),
    body: z.string().min(1, 'Body is required'),
    data: z.record(z.string(), jsonSchema.optional()).optional(),
    deepLink: z.string().optional(),
    imageUrl: z.string().optional(),
    sound: z.string().optional(),
  }),
});

export const createNotificationTemplateVariantRequestSchema = z.object({
  body: z.object({
    locale: localeSchema,
    title: z.string().min(1, 'Title is required'),
    body: z.string().min(1, 'Body is required'),
    data: z.record(z.string(), jsonSchema.optional()).optional(),
    deepLink: z.string().optional(),
    imageUrl: z.string().optional(),
    sound: z.string().optional(),
  }),
});

export const createNotificationTemplateCommandSchema = z.object({
  key: z.string().min(1, 'Key is required'),
  title: z.string().min(1, 'Title is required'),
  body: z.string().min(1, 'Body is required'),
  data: z.record(z.string(), jsonSchema.optional()).optional(),
  deepLink: z.string().optional(),
  imageUrl: z.string().optional(),
  sound: z.string().optional(),
  createdById: z.string().optional(),
});

export const createNotificationTemplateVariantCommandSchema = z.object({
  templateId: z.string().min(1, 'Template ID is required'),
  locale: localeSchema,
  title: z.string().min(1, 'Title is required'),
  body: z.string().min(1, 'Body is required'),
  data: z.record(z.string(), jsonSchema.optional()).optional(),
  deepLink: z.string().optional(),
  imageUrl: z.string().optional(),
  sound: z.string().optional(),
});
