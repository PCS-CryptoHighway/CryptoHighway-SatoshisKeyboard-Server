import z from 'zod';
import { localeSchema, timezoneSchema } from '../../../utils/time';
import { NotificationTopic } from '@prisma/client';

export const createUserNotificationPreferenceRequestSchema = z.object({
  body: z.object({
    pushEnabled: z.boolean(),
    locale: localeSchema,
    timezone: timezoneSchema,
    allowedTopics: z.array(z.nativeEnum(NotificationTopic)),
  }),
});

export const createUserNotificationPreferenceCommandSchema = z
  .object({
    userId: z.string().min(1, 'User ID is required'),
    pushEnabled: z.boolean(),
    // X325: sunucunun kendi yazımı dil/saat dilimini UYDURMAZ — bilinmiyorsa
    // gönderilmez, satır NULL doğar. İstemci istek şeması (yukarıda) ZORUNLU kalır.
    locale: localeSchema.optional(),
    timezone: timezoneSchema.optional(),
    allowedTopics: z.array(z.nativeEnum(NotificationTopic)),
  })
  .strict();
