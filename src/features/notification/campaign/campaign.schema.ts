import { CampaignStatus, CampaignType, NotificationTopic } from '@prisma/client';
import z from 'zod';
import { jsonSchema } from '../../../utils/zod';

export const createNotificationCampaignRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    type: z.nativeEnum(CampaignType),
    status: z.nativeEnum(CampaignStatus),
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
  }),
});

export const createNotificationCampaignCommandSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  type: z.nativeEnum(CampaignType),
  status: z.nativeEnum(CampaignStatus),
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
