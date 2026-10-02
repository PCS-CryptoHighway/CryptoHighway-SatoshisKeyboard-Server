import { Prisma, RewardCampaignType, RewardTaskType, UserRewardStatus } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { HttpError } from '../../../core/types/error';
import {
  createRewardCampaignCommandSchema,
  updateRewardCampaignCommandSchema,
} from './reward.campaign.schema';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { buildWhere } from '../../../utils/filter-parser';
import {
  REWARD_CAMPAIGN_SORT_CFG,
  REWARD_CAMPAIGN_CURSOR_DEFAULTS,
} from './reward.campaign.config';
import { kampanyaAciklamasi, tekGunlukOdul } from './kampanya-metni';

const DEFAULT_DURATION_DAYS = 30;
const DEFAULT_DAILY_REWARD_USD = new Prisma.Decimal('100000');

export const createRewardCampaign = async (data: unknown) => {
  try {
    logger.debug('reward.campaign.create.start', { data });
    const input = validate(createRewardCampaignCommandSchema, data);

    const durationDays = input.durationDays ?? DEFAULT_DURATION_DAYS;
    const type = input.type ?? RewardCampaignType.NEW_USER_DAILY;

    let tasks = input.tasks ?? [];

    if (!tasks.length && type === RewardCampaignType.NEW_USER_DAILY) {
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
      const val = (t.rewardUsd as Prisma.Decimal) ?? new Prisma.Decimal(0);
      return acc.plus(val);
    }, new Prisma.Decimal(0));

    const result = await prisma.$transaction(async tx => {
      const campaign = await tx.rewardCampaign.create({
        data: {
          name: input.name,
          type,
          durationDays,
          isActive: input.isActive ?? true,
          totalPotentialRewardUsd,
          maxParticipants: input.maxParticipants,
          description: input.description,
          rewards: input.rewards as any,
        },
      });

      if (tasks.length > 0) {
        await tx.rewardDailyTask.createMany({
          data: tasks.map(t => ({
            campaignId: campaign.id,
            dayIndex: t.dayIndex!,
            taskType: t.taskType!,
            rewardUsd: t.rewardUsd as Prisma.Decimal,
            rewards: t.rewards as any,
            taskParams: t.taskParams ?? undefined,
          })),
          skipDuplicates: true,
        });
      }

      return campaign;
    });

    if (type === RewardCampaignType.FIRST_N_USERS && result.isActive) {
      // Trigger async backfill for existing users
      // Importing dynamically or at top level? Top level is better but watch for circular deps.
      // `reward.service.ts` imports `reward.campaign.service.ts` (createUserRewardCampaignForUser).
      // So importing `reward.service.ts` here creates a cycle:
      // reward.service -> reward.campaign.service -> reward.service.
      // We should use dynamic import or event queue to avoid cycle.
      // Using dynamic import for safety.
      import('../reward.service').then(({ distributeToExistingUsers }) => {
        distributeToExistingUsers(result.id).catch(err =>
          logger.error('reward.campaign.create.backfill_error', { err }),
        );
      });
    }

    logger.info('reward.campaign.create.success', { id: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardCampaign');
  }
};

export const updateRewardCampaign = async (data: unknown) => {
  try {
    logger.debug('reward.campaign.update.start', { data });
    const input = validate(updateRewardCampaignCommandSchema, data);

    const campaign = await prisma.rewardCampaign.update({
      where: { id: input.id },
      data: {
        name: input.name,
        isActive: input.isActive,
        maxParticipants: input.maxParticipants,
        rewards: input.rewards as any, // allow updating implicit rewards
        description: input.description,
      },
    });

    if (campaign.type === RewardCampaignType.FIRST_N_USERS && campaign.isActive) {
      // Trigger backfill (idempotent safe)
      import('../reward.service').then(({ distributeToExistingUsers }) => {
        distributeToExistingUsers(campaign.id).catch(err =>
          logger.error('reward.campaign.update.backfill_error', { err }),
        );
      });
    }

    logger.info('reward.campaign.update.success', { id: campaign.id });
    return campaign;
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

export const getRewardCampaigns = async (req: ListItemRequest) => {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['name'],
    });
    const orderByRaw = buildOrderBy(
      sort,
      REWARD_CAMPAIGN_SORT_CFG,
      REWARD_CAMPAIGN_CURSOR_DEFAULTS,
    );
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

/**
 * 🎁 OYUNCU GÖRÜNÜMÜ — aktif kampanyalar (2026-08-25)
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════
 * iOS `RewardViewModel.fetchCampaigns()` `GET /rewards/campaigns` çağırıyordu;
 * o yol `requirePermission('reward/campaign/READ', ['ADMIN'])` ile korunuyordu
 * ⇒ **normal oyuncu her seferinde 403 alıyordu** ve Rewards ekranı hiç
 * dolmuyordu. Hiçbir test kırılmadı, hiçbir log kırmızı yanmadı: ekran
 * sessizce boştu ([[feedback_vakum_basari]] ailesi — "çalışmıyor" ile
 * "içerik yok" aynı şekle sahipti).
 *
 * Git geçmişi bunun bir dark-launch OLMADIĞINI gösteriyor: `reward system
 * added` → `swagger configuration`; dosyanın tamamı **admin CRUD** için
 * yazılmış ve oyuncu ucu hiç doğmamış. Emsal `quest.route.ts`: oyuncu uçları
 * `requirePermission` taşımaz, giriş yeterlidir.
 *
 * ⚠ YÖN KURALI (Reader): *"Swift'i EKSİLTME, sunucuyu geliştir."* iOS'ta
 * ekran VAR ve doğru; eksik olan sunucu ucuydu.
 *
 * ⚠ EN AZ YETKİ: admin listesi (arama/sıralama/cursor + pasif kampanyalar)
 * DOKUNULMADI. Bu uç yalnız `isActive: true` döndürür ve admin-only alan
 * taşımaz — oyuncuya gösterilmek üzere yazılmış alanların aynısı.
 */
/**
 * Kayıtlı kampanyanın açıklaması (`KAMPANYA_METINLERI`) oyuncunun diline ve
 * kampanyanın kendi sayılarına göre kurulur (P1X adı görünmez, sayı sanal $).
 * Kayıt yoksa ya da görevler tek bir günlük ödül taşımıyorsa DB metni kalır.
 */
export const getActiveRewardCampaignsForPlayer = async (locale?: string) => {
  const satirlar = await prisma.rewardCampaign.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      type: true,
      durationDays: true,
      isActive: true,
      totalPotentialRewardUsd: true,
      maxParticipants: true,
      currentParticipants: true,
      description: true,
      createdAt: true,
      dailyTasks: { select: { rewardUsd: true } },
    },
  });
  return satirlar.map(({ dailyTasks, ...kampanya }) => {
    const gunlukP1x = tekGunlukOdul(dailyTasks.map(t => t.rewardUsd));
    const aciklama =
      gunlukP1x == null
        ? null
        : kampanyaAciklamasi(kampanya.id, locale, { gunlukP1x, gun: kampanya.durationDays });
    return aciklama == null ? kampanya : { ...kampanya, description: aciklama };
  });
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

    // 🔴 SAYAÇ BURADA ARTMIYORDU (düzeltildi 2026-08-25).
    //
    // Ölçüm (prod): `New User Daily Starter` kampanyasında **17 katılım
    // kaydı** vardı ve `currentParticipants` **0** yazıyordu. O alan iOS
    // `RewardCampaign` DTO'suyla ekrana gidiyor ⇒ **17 kişi katılmışken
    // oyuncu "0 katılımcı" okuyordu.**
    //
    // Sebep: sayacı artıran İKİ kod yolu da `type: 'FIRST_N_USERS'` dalında
    // (slot yarışı için atomik `updateMany`). `NEW_USER_DAILY` katılımı ise
    // buradan geçiyor ve sayaca hiç dokunmuyordu — iki kampanya tipi, tek
    // alan, tek yazıcı.
    //
    // ⚠ Bu bir GERÇEK ihlalidir (Authenticity yasa-1): ekrandaki sayı
    // veriyle uyuşmuyordu. Ve sessizdi — hiçbir test, hiçbir log, hiçbir
    // nöbet bunu göremezdi çünkü "0" geçerli bir sayıdır.
    //
    // ⚠ `maxParticipants` KONTROLÜ BURAYA EKLENMEDİ: NEW_USER_DAILY bir
    // slot yarışı değil (kampanyanın `maxParticipants`ı null). Kontrol
    // eklemek, olmayan bir kıtlığı koda yazmak olurdu.
    await tx.rewardCampaign.update({
      where: { id: campaign.id },
      data: { currentParticipants: { increment: 1 } },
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
