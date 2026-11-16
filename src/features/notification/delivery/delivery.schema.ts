import { DeliveryStatus, NotificationTopic } from '@prisma/client';
import z from 'zod';
import { jsonSchema } from '../../../utils/zod';

/** X309 · KARAR 166 K1: zil metni iki dilde. Yoksa alan hiç yazılmaz (çıplak `null` değil). */
const zilMetniSemasi = z.object({ title: z.string().min(1), body: z.string().min(1) });
export const textByLangSemasi = z.object({ en: zilMetniSemasi, tr: zilMetniSemasi });

export const createNotificationDeliveryCommandSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  // ⚠ Şemada olmayan alanı zod sessizce siler → satır tek dilli doğar (X309 S6).
  textByLang: textByLangSemasi.optional(),

  deviceTokenId: z.string().nullish(),
  userId: z.string().nullish(),

  dataJson: z.record(z.string(), jsonSchema.optional()).optional(),
  deepLink: z.string().nullish(),
  imageUrl: z.string().url().nullish(),
  sound: z.string().nullish(),

  status: z.nativeEnum(DeliveryStatus).default(DeliveryStatus.QUEUED),
  topic: z.nativeEnum(NotificationTopic).nullish(),
  locale: z.string().nullish(),
  timezone: z.string().nullish(),

  campaignId: z.string().uuid().nullish(),
  campaignRunId: z.string().uuid().nullish(),

  dedupeKey: z.string().nullish(),
  ttlSeconds: z.number().int().positive().nullish(),
});

export const createManyNotificationDeliveriesCommandSchema = z.array(
  createNotificationDeliveryCommandSchema,
);
