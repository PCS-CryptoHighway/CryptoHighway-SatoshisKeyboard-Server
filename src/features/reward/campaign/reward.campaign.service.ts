import { Prisma, RewardCampaignType, RewardTaskType, UserRewardStatus } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { HttpError } from '../../../core/types/error';
import { createRewardCampaignCommandSchema } from './reward.campaign.schema';
import { CreateRewardCampaignInput } from '../reward.types';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/order-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { buildWhere } from '../../../utils/filter-parser';

const DEFAULT_DURATION_DAYS = 30;
const DEFAULT_DAILY_REWARD_USD = new Prisma.Decimal('100000');

export const createRewardCampaign = async (data: unknown) => {
  try {
    logger.debug('reward.campaign.create.start', { data });
    const input = validate<CreateRewardCampaignInput>(createRewardCampaignCommandSchema, data);

    const durationDays = input.durationDays ?? DEFAULT_DURATION_DAYS;
    const type = input.type ?? RewardCampaignType.NEW_USER_DAILY;

    let tasks = input.tasks ?? [];

    if (!tasks.length) {
      // Eğer task listesi verilmediyse: 1..durationDays arası her güne aynı görevi yaz
      tasks = Array.from({ length: durationDays }, (_, idx) => ({
        dayIndex: idx + 1,
        taskType: RewardTaskType.APPLY_SIGNAL_ONCE,
        rewardUsd: DEFAULT_DAILY_REWARD_USD,
      }));
    } else {
      // dayIndex vermediyse sırayla doldur
      let currentDay = 1;
      tasks = tasks.map(t => {
        const dayIndex = t.dayIndex ?? currentDay++;
        return {
          ...t,
          dayIndex,
          taskType: t.taskType ?? RewardTaskType.APPLY_SIGNAL_ONCE,
          rewardUsd: (t.rewardUsd as Prisma.Decimal | undefined) ?? DEFAULT_DAILY_REWARD_USD,
        };
      });
    }

    const totalPotentialRewardUsd = tasks.reduce((acc, t) => {
      const val = t.rewardUsd as Prisma.Decimal;
      return acc.plus(val);
    }, new Prisma.Decimal(0));

    const result = await prisma.$transaction(async tx => {
      const campaign = await tx.rewardCampaign.create({
        data: {
          name: input.name,
          type,
          durationDays,
          isActive: true,
          totalPotentialRewardUsd,
        },
      });

      await tx.rewardDailyTask.createMany({
        data: tasks.map(t => ({
          campaignId: campaign.id,
          dayIndex: t.dayIndex!,
          taskType: t.taskType!,
          rewardUsd: t.rewardUsd as Prisma.Decimal,
          taskParams: t.taskParams ?? undefined,
        })),
        skipDuplicates: true,
      });

      return campaign;
    });

    logger.info('reward.campaign.create.success', { id: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardCampaign');
  }
};

export const getRewardCampaignById = async (id: string) => {
  try {
    const campaign = await prisma.rewardCampaign.findUnique({
      where: { id },
      include: { dailyTasks: true },
    });
    if (!campaign) throw new HttpError(404, 'Reward campaign not found');
    return campaign;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardCampaign');
  }
};

const REWARD_CAMPAIGN_SORT_CFG = {
  createdAt: { field: 'createdAt', order: 'desc' as const },
};

const REWARD_CAMPAIGN_CURSOR_DEFAULTS = {
  orderBy: [{ createdAt: 'desc' as const }],
  idField: 'id',
};

export const getRewardCampaigns = async (req: ListItemRequest) => {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['name'],
    });
    const orderByRaw = buildOrderBy(sort, REWARD_CAMPAIGN_SORT_CFG, REWARD_CAMPAIGN_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.rewardCampaign.findMany,
      sortCfg: REWARD_CAMPAIGN_SORT_CFG,
      cursorDefaults: REWARD_CAMPAIGN_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardCampaign');
  }
};

export const findActiveNewUserRewardCampaign = async () => {
  return prisma.rewardCampaign.findFirst({
    where: {
      isActive: true,
      type: RewardCampaignType.NEW_USER_DAILY,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
};

export const createUserRewardCampaignForUser = async (userId: string) => {
  const campaign = await findActiveNewUserRewardCampaign();
  if (!campaign) {
    logger.debug('reward.userCampaign.skip_no_active_campaign', { userId });
    return null;
  }

  const existing = await prisma.userRewardCampaign.findFirst({
    where: {
      userId,
      campaignId: campaign.id,
    },
  });
  if (existing) {
    logger.debug('reward.userCampaign.exists', { userId, campaignId: campaign.id });
    return existing;
  }

  const now = new Date();
  const startDate = startOfUtcDay(now);
  const endDate = addDays(startDate, campaign.durationDays - 1);

  const created = await prisma.$transaction(async tx => {
    const userCampaign = await tx.userRewardCampaign.create({
      data: {
        userId,
        campaignId: campaign.id,
        status: UserRewardStatus.ACTIVE,
        startDate,
        endDate,
      },
    });

    const days = Array.from({ length: campaign.durationDays }, (_, idx) => ({
      userId,
      campaignId: campaign.id,
      userCampaignId: userCampaign.id,
      dayIndex: idx + 1,
      date: addDays(startDate, idx),
    }));

    await tx.userRewardProgress.createMany({
      data: days,
      skipDuplicates: true,
    });

    return userCampaign;
  });

  logger.info('reward.userCampaign.created', { userId, campaignId: campaign.id });
  return created;
};

const startOfUtcDay = (d: Date) => {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

const addDays = (d: Date, days: number) => {
  const ms = d.getTime() + days * 24 * 60 * 60 * 1000;
  return new Date(ms);
};


