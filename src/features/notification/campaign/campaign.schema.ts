import { CampaignStatus, CampaignType, NotificationTopic } from '@prisma/client';
import z from 'zod';
import { jsonSchema } from '../../../utils/zod';
import { CronExpressionParser } from 'cron-parser';
import { isValidTimeZone } from '../../../utils/time';

export const createNotificationCampaignRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is required'),
      type: z.nativeEnum(CampaignType).optional(),
      status: z.enum([CampaignStatus.SCHEDULED, CampaignStatus.DRAFT]).optional(),
      scheduledAt: z.string().datetime({ message: 'Invalid datetime string.' }).optional(),
      cron: z.string().optional(),
      tz: z.string().refine(isValidTimeZone, 'Invalid IANA timezone string.').optional(),
      audienceFilter: z.any().optional(),
      includeTopics: z.array(z.nativeEnum(NotificationTopic)).optional(),
      excludeTopics: z.array(z.nativeEnum(NotificationTopic)).optional(),
      templateId: z.string().optional(),
      titleOverride: z.string().optional(),
      bodyOverride: z.string().optional(),
      data: z.record(z.string(), jsonSchema.optional()).optional(),
      deepLink: z.string().optional(),
      imageUrl: z.string().optional(),
      sound: z.string().optional(),
    })
    .refine(
      data => {
        if (data.cron) {
          try {
            CronExpressionParser.parse(data.cron, { tz: data.tz });
            return true;
          } catch (e) {
            return false;
          }
        }
        return true;
      },
      {
        message: 'Invalid cron expression or timezone.',
        path: ['cron'],
      },
    )
    .refine(
      data => {
        if (data.type === CampaignType.RECURRING) {
          return !!data.cron;
        }
        return true;
      },
      {
        message: 'Recurring campaigns must have a `cron` expression.',
        path: ['cron'],
      },
    )
    .refine(
      data => {
        if (data.type !== CampaignType.RECURRING && data.cron) {
          return false;
        }
        return true;
      },
      {
        message: 'Cron expression is only allowed for RECURRING campaigns.',
        path: ['cron'],
      },
    ),
});

export const createNotificationCampaignCommandSchema = z
  .object({
    name: z.string(),
    type: z.nativeEnum(CampaignType).optional(),
    status: z.enum([CampaignStatus.SCHEDULED, CampaignStatus.DRAFT]).optional(),
    scheduledAt: z.string().datetime().optional(),
    cron: z.string().optional(),
    tz: z.string().optional(),
    audienceFilter: z.any().optional(),
    includeTopics: z.array(z.nativeEnum(NotificationTopic)).optional(),
    excludeTopics: z.array(z.nativeEnum(NotificationTopic)).optional(),
    templateId: z.string().optional(),
    titleOverride: z.string().optional(),
    bodyOverride: z.string().optional(),
    data: z.record(z.string(), jsonSchema.optional()).optional(),
    deepLink: z.string().optional(),
    imageUrl: z.string().optional(),
    sound: z.string().optional(),
    createdById: z.string().optional(),
  })
  .transform((data, ctx) => {
    const finalType = data.type ?? CampaignType.ONE_OFF;
    const finalStatus = data.status ?? CampaignStatus.SCHEDULED;
    const finalTz = data.tz ?? 'UTC';

    let finalIncludeTopics = data.includeTopics;
    if (!finalIncludeTopics || finalIncludeTopics.length === 0) {
      finalIncludeTopics = [NotificationTopic.MARKETING];
    }

    if (finalStatus === CampaignStatus.SCHEDULED && finalType === CampaignType.RECURRING) {
      if (!data.cron) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Recurring scheduled campaigns must have a `cron` expression.',
          path: ['cron'],
        });
        return z.NEVER;
      }
      try {
        CronExpressionParser.parse(data.cron, { tz: finalTz });
      } catch (e) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Invalid cron expression.',
          path: ['cron'],
        });
        return z.NEVER;
      }
    }

    let finalScheduledAt: Date | null = null;
    let finalCron: string | null = data.cron || null;

    if (finalStatus === CampaignStatus.SCHEDULED) {
      if (finalType === CampaignType.RECURRING) {
        const interval = CronExpressionParser.parse(data.cron!, { tz: finalTz });
        finalScheduledAt = interval.next().toDate();
      } else {
        finalCron = null;
        const parsedDate = data.scheduledAt ? new Date(data.scheduledAt) : null;

        if (parsedDate && parsedDate.getTime() > Date.now()) {
          finalScheduledAt = parsedDate;
        } else {
          finalScheduledAt = new Date();
        }
      }
    }
    return {
      name: data.name,
      type: finalType,
      status: finalStatus,
      scheduledAt: finalScheduledAt,
      cron: finalCron,
      tz: finalTz,
      audienceFilter: data.audienceFilter,
      includeTopics: finalIncludeTopics,
      excludeTopics: data.excludeTopics,
      templateId: data.templateId,
      titleOverride: data.titleOverride,
      bodyOverride: data.bodyOverride,
      data: data.data,
      deepLink: data.deepLink,
      imageUrl: data.imageUrl,
      sound: data.sound,
      createdById: data.createdById,
    };
  });

export const updateNotificationCampaignRequestSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    type: z.nativeEnum(CampaignType).optional(),
    status: z.nativeEnum(CampaignStatus).optional(),
    scheduledAt: z.string().datetime().optional(),
    cron: z.string().optional(),
    tz: z.string().optional(),
  }),
});

export const updateNotificationCampaignCommandSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  name: z.string().optional(),
  type: z.nativeEnum(CampaignType).optional(),
  status: z.nativeEnum(CampaignStatus).optional(),
  scheduledAt: z.string().datetime().optional(),
  cron: z.string().optional(),
  tz: z.string().optional(),
});
