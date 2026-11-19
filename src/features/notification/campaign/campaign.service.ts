import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import {
  createNotificationCampaignCommandSchema,
  updateNotificationCampaignCommandSchema,
} from './campaign.schema';
import prisma from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import logger from '../../../core/config/logger';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { buildWhere } from '../../../utils/filter-parser';
import {
  NOTIFICATION_CAMPAIGN_SORT_CFG,
  NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS,
  NOTIFICATION_CAMPAIGN_RUN_SORT_CFG,
  NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS,
} from './campaign.config';
import {
  CampaignRun,
  CampaignStatus,
  CampaignType,
  DeliveryStatus,
  NotificationTopic,
} from '@prisma/client';
import { getEligibleUserIdsForCampaign } from '../preference/preference.service';
import { getActiveDevicesForUsers } from '../device/device.service';
import { getRenderedTemplateMap } from '../template/template.service';
import { createManyDeliveries } from '../delivery/delivery.service';
import {
  CIHAZSIZ_SAAT_DILIMI,
  CIHAZSIZ_YEREL,
  ZIL_YERELI,
  zilMetinleriKur,
} from '../delivery/delivery.text-by-lang';

export const createNotificationCampaign = async (data: unknown) => {
  try {
    logger.debug('notification.campaign.create.start', { data });
    const parsed = validate(createNotificationCampaignCommandSchema, data);
    const result = await prisma.notificationCampaign.create({
      data: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationCampaign');
  }
};

export const getNotificationCampaignById = async (id: string) => {
  try {
    const result = await prisma.notificationCampaign.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, 'Notification campaign not found');
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationCampaign');
  }
};

export const getNotificationCampaigns = async (req: ListItemRequest) => {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['name'],
    });
    const orderByRaw = buildOrderBy(
      sort,
      NOTIFICATION_CAMPAIGN_SORT_CFG,
      NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.notificationCampaign.findMany,
      sortCfg: NOTIFICATION_CAMPAIGN_SORT_CFG,
      cursorDefaults: NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationCampaign');
  }
};

export const updateNotificationCampaign = async (data: unknown) => {
  try {
    const parsed = validate(updateNotificationCampaignCommandSchema, data);
    const result = await prisma.notificationCampaign.update({
      where: { id: parsed.id },
      data: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationCampaign');
  }
};

export const executeNotificationCampaign = async (id: string) => {
  let run: CampaignRun | undefined = undefined;
  try {
    logger.debug('notification.campaign.execute.start', { id });
    const { campaign, run: campaignRun } = await startNotificationCampaignRun(id);
    run = campaignRun;
    const eligibleUserIds = await getEligibleUserIdsForCampaign({
      includeTopics: campaign.includeTopics,
      excludeTopics: campaign.excludeTopics,
    });
    const allDevices = await getActiveDevicesForUsers(eligibleUserIds);
    const userDeviceMap = new Map<string, typeof allDevices>();
    allDevices.forEach(d => {
      const existing = userDeviceMap.get(d.userId) || [];
      existing.push(d);
      userDeviceMap.set(d.userId, existing);
    });
    // X309 · KARAR 166 K1: EN + TR her zaman çözülür (zil satırı iki dili taşır);
    // cihaz dilleri push metni içindir. Bugüne dek hiç cihaz yokken harita yalnız
    // tr-TR taşıyordu → cihazsız oyuncunun dili başka oyuncuların cihazına bağlıydı.
    const uniqueLocales = [...new Set([...allDevices.map(d => d.locale), ...Object.values(ZIL_YERELI)])];
    const contentMap = await getRenderedTemplateMap(campaign.templateId, uniqueLocales);
    // Override tek dilli bir metindir → o kampanyanın satırlarında alan yazılmaz.
    const textByLang =
      campaign.titleOverride != null || campaign.bodyOverride != null
        ? undefined
        : zilMetinleriKur(yerel => contentMap.get(yerel));
    const deliveriesToCreate: any[] = [];
    for (const userId of eligibleUserIds) {
      const userDevices = userDeviceMap.get(userId);

      if (userDevices && userDevices.length > 0) {
        userDevices.forEach(device => {
          const content = contentMap.get(device.locale) ?? contentMap.get('tr-TR');
          const title = campaign.titleOverride ?? content?.title;
          const body = campaign.bodyOverride ?? content?.body;

          if (title && body) {
            deliveriesToCreate.push({
              campaignId: campaign.id,
              campaignRunId: campaignRun.id,
              userId: userId,
              deviceTokenId: device.id,
              topic: NotificationTopic.MARKETING,
              locale: device.locale,
              timezone: device.timezone,
              title: title,
              body: body,
              textByLang,
              dataJson: campaign.data ?? content?.dataJson ?? undefined,
              deepLink: campaign.deepLink ?? content?.deepLink,
              imageUrl: campaign.imageUrl ?? content?.imageUrl,
              sound: campaign.sound ?? content?.sound,
              status: DeliveryStatus.QUEUED,
            });
          }
        });
      } else {
        // HÜKÜM SÜPÜRMESİ (2026-08-09): cihazsız fallback tr-TR'ye sabitliydi —
        // global hedefte EN kullanıcıya Türkçe pazarlama iner (seed politikası
        // 'İngilizce master' iken çelişki); tr-TR içerik yoksa teslimat SESSİZCE
        // atlanırdı. Fallback: en-US master → yoksa eldeki İLK içerik; atlanan
        // teslimat artık loglanır.
        // X309 · KARAR 166 K3: en-US artık her zaman çözülür → cihazsız satır EN + Etc/UTC.
        const fallback =
          contentMap.get(CIHAZSIZ_YEREL) ?? contentMap.get('tr-TR') ?? [...contentMap.values()][0];
        const fallbackLocale = CIHAZSIZ_YEREL;
        const title = campaign.titleOverride ?? fallback?.title;
        const body = campaign.bodyOverride ?? fallback?.body;

        if (!title || !body) {
          logger.warn('campaign.delivery.skipped_no_content', {
            campaignId: campaign.id,
            userId,
            locales: [...contentMap.keys()],
          });
        }
        if (title && body) {
          deliveriesToCreate.push({
            campaignId: campaign.id,
            campaignRunId: campaignRun.id,
            userId: userId,
            deviceTokenId: null,
            topic: NotificationTopic.MARKETING,
            locale: fallbackLocale,
            timezone: CIHAZSIZ_SAAT_DILIMI,
            title: title,
            body: body,
            textByLang,
            dataJson: campaign.data ?? fallback?.dataJson ?? undefined,
            deepLink: campaign.deepLink ?? fallback?.deepLink,
            imageUrl: campaign.imageUrl ?? fallback?.imageUrl,
            sound: campaign.sound ?? fallback?.sound,
            status: DeliveryStatus.QUEUED,
          });
        }
      }
    }
    await createManyDeliveries(deliveriesToCreate);

    await endNotificationCampaignRun({
      runId: campaignRun.id,
      campaignId: campaign.id,
      targetCount: eligibleUserIds.length,
      sentCount: deliveriesToCreate.length,
      type: campaign.type,
    });
  } catch (error) {
    if (run) {
      await failNotificationCampaignRun(run, error as Error);
    }
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationCampaign');
  }
};

export const getDueCampaignsIds = async () => {
  const campaigns = await prisma.notificationCampaign.findMany({
    where: {
      status: CampaignStatus.SCHEDULED,
      scheduledAt: { lte: new Date() },
    },
    take: 100,
    select: { id: true },
  });
  return campaigns.map(campaign => campaign.id);
};

const startNotificationCampaignRun = async (campaignId: string) => {
  try {
    const campaign = await prisma.notificationCampaign.update({
      where: { id: campaignId, status: CampaignStatus.SCHEDULED },
      data: {
        status: CampaignStatus.RUNNING,
        startedAt: new Date(),
      },
    });

    const run = await prisma.campaignRun.create({
      data: {
        campaignId: campaignId,
        status: CampaignStatus.RUNNING,
        plannedAt: campaign.scheduledAt ?? new Date(),
      },
    });

    return { campaign, run };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationCampaign');
  }
};

type EndNotificationCampaignRunPayload = {
  runId: string;
  campaignId: string;
  targetCount: number;
  sentCount: number;
  type: CampaignType;
};
const endNotificationCampaignRun = async (payload: EndNotificationCampaignRunPayload) => {
  const { runId, campaignId, targetCount, sentCount, type } = payload;
  await prisma.campaignRun.update({
    where: { id: runId },
    data: {
      status: CampaignStatus.COMPLETED,
      completedAt: new Date(),
      targetCount,
      sentCount,
    },
  });
  if (type !== CampaignType.RECURRING) {
    await prisma.notificationCampaign.update({
      where: { id: campaignId },
      data: { status: CampaignStatus.COMPLETED },
    });
  } else {
    await prisma.notificationCampaign.update({
      where: { id: campaignId },
      data: { status: CampaignStatus.SCHEDULED },
    });
  }
};

const failNotificationCampaignRun = async (run: CampaignRun, error: Error) => {
  try {
    await prisma.campaignRun.update({
      where: { id: run.id },
      data: {
        status: CampaignStatus.FAILED,
        completedAt: new Date(),
        lastError: error.message,
      },
    });

    await prisma.notificationCampaign.update({
      where: { id: run.campaignId },
      data: {
        status: CampaignStatus.FAILED,
        lastError: error.message,
      },
    });
  } catch (dbError) {
    logger.error('CRITICAL: Failed to fail campaign run', {
      runId: run.id,
      originalError: error.message,
      dbError,
    });
  }
};

export const getNotificationCampaignRuns = async (req: ListItemRequest) => {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['name'],
    });
    const orderByRaw = buildOrderBy(
      sort,
      NOTIFICATION_CAMPAIGN_RUN_SORT_CFG,
      NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.campaignRun.findMany,
      sortCfg: NOTIFICATION_CAMPAIGN_RUN_SORT_CFG,
      cursorDefaults: NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS,
      where: {
        ...baseWhere,
      },
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationCampaign');
  }
};
