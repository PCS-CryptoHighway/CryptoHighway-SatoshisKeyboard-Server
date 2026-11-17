import { Prisma, RewardCampaignType, RewardTaskType, UserRewardStatus, NotificationTopic, MemoryCoreTransactionType } from '@prisma/client';
import { UnrecoverableError } from 'bullmq';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { RewardEventPayload } from './reward.types';
import { YENIDEN_DENEME_UFKU_MS, userCreatedIsiSuruyorMu } from './reward.queue';
import {
  createUserRewardCampaignForUser,
  findActiveNewUserRewardCampaign,
} from './campaign/reward.campaign.service';
import { depositFunds } from '../memoryCore/memoryCore.service';
import { REWARD_TASK_STRATEGIES } from './reward.strategy.map';
import { RewardTaskParams } from './reward.strategy.types';
import { sendNotificationEvent } from '../notification/notification.queue';
import { tryGrantEarlyUserReward } from './early-user-reward.service'; // Active: invoked from handleUserCreated below (first-10k Basic gift path).
import { addUserItemByCode } from '../user/item/user.item.service';

const EVENT_TO_TASK_TYPE: Record<string, RewardTaskType> = {
  SIGNAL_APPLIED: RewardTaskType.APPLY_SIGNAL_ONCE,
  ORDER_CREATED: RewardTaskType.CREATE_ORDER_AT_LEAST_N,
  USER_LOGIN: RewardTaskType.LOGIN_ONCE,
};

export const grantReward = async (tx: Prisma.TransactionClient, userId: string, rewards: any) => {
  if (!rewards) return;
  const rewardList = Array.isArray(rewards) ? rewards : [rewards];

  for (const reward of rewardList) {
    if (reward.type === 'P1X') {
      await depositFunds(
        tx,
        {
          userId,
          amount: new Prisma.Decimal(reward.amount),
          source: 'BALANCE',
        },
        {
          type: MemoryCoreTransactionType.REWARD,
          referenceType: 'REWARD_GRANT',
          description: 'P1X reward granted',
        },
      );
    } else if (reward.type === 'GOLD' || reward.type === 'ITEM') {
      const code = reward.type === 'ITEM' ? reward.itemCode : reward.type;
      // ⚠ Genel ödül geçidi — kazanımın CİNSİ burada bilinmiyor (para
      // birimi de nesne de buradan akıyor). Uydurmak yerine `UNKNOWN`.
      await addUserItemByCode(
        tx, userId, code, reward.quantity ?? reward.amount ?? 1, 0, 'EARNED',
        'UNKNOWN',
      );
    }
  }
};

export const checkAndGrantFirstNUsersReward = async (userId: string) => {
  try {
    const campaigns = await prisma.rewardCampaign.findMany({
      where: {
        type: 'FIRST_N_USERS',
        isActive: true,
      },
    });

    for (const campaign of campaigns) {
      if (campaign.maxParticipants && campaign.currentParticipants >= campaign.maxParticipants) {
        continue;
      }

      await prisma.$transaction(async tx => {
        // Atomic increment check: Update ONLY IF currentParticipants < maxParticipants
        // This prevents race conditions where multiple requests read the same value and increment past the limit.
        const updateResult = await tx.rewardCampaign.updateMany({
          where: {
            id: campaign.id,
            isActive: true, // Ensure it's still active
            currentParticipants: {
              lt: campaign.maxParticipants ?? 999999999, // Less than max
            },
          },
          data: {
            currentParticipants: {
              increment: 1,
            },
          },
        });

        if (updateResult.count === 0) {
          // Failed to increment, meaning limit reached or campaign inactive
          return;
        }

        // Check if user already got this reward to avoid duplicates (just in case)
        const existing = await tx.userRewardCampaign.findUnique({
          where: {
            userId_campaignId: {
              userId,
              campaignId: campaign.id,
            },
          },
        });

        if (existing) {
          // User already has a reward record for this campaign → skip granting again
          // (idempotency guard). The slot increment above is intentionally NOT rolled
          // back: each registration attempt consumes one of the first-N slots.
          return;
        }

        await tx.userRewardCampaign.create({
          data: {
            userId,
            campaignId: campaign.id,
            status: UserRewardStatus.COMPLETED,
            startDate: new Date(),
            endDate: new Date(),
          },
        });

        if (campaign.rewards) {
          await grantReward(tx, userId, campaign.rewards);
        }

        // Send notification outside of transaction (or inside, job queue is safe)
        // Ideally we want to be sure tx committed, but bullmq add is async.
        // Putting it here means if tx fails, we might still send? No, if this is inside async tx callback...
        // Wait, prisma $transaction(async tx => {...}) waits for promise.
        // If we await sendNotificationEvent inside, and it fails, tx rolls back?
        // Queue add checks redis. Safe to do after tx or inside if we don't mind rollback on queue error.
        // Better: do it after transaction success.
      });

      // Send notification after successful transaction
      try {
        await sendNotificationEvent({
          userId,
          topic: NotificationTopic.SYSTEM,
          templateKey: 'campaign_reward_granted',
          data: {
            campaignName: campaign.name,
            rewardType: 'FIRST_N_USERS',
          },
        });
      } catch (e) {
        logger.warn('reward.first_n_users.notification_failed', { userId, error: e });
      }
    }
  } catch (error) {
    logger.error('reward.first_n_users.error', { userId, error });
  }
};

/**
 * Backfill rewards for existing users when a campaign is activated or created.
 * Grants rewards to the first N users (by createdAt) who haven't received it yet.
 */
export const distributeToExistingUsers = async (campaignId: string) => {
  try {
    const campaign = await prisma.rewardCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!campaign || !campaign.isActive || campaign.type !== 'FIRST_N_USERS') {
      return;
    }

    const max = campaign.maxParticipants ?? 10000;
    const current = campaign.currentParticipants;

    if (current >= max) {
      return;
    }

    const remainingSlots = max - current;

    // Find candidate users: Oldest first, limit to remaining slots + buffer
    // efficient approach: Stream or chunk. For "First 10k", fetching 10k IDs is okay.
    // We need users who DO NOT have this campaign.

    // 1. Get IDs of users who already have this campaign (to exclude them)
    //    Actually, simpler: Get first N users, check if they have it.

    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      take: max, // We only care about the first N users globally
      select: { id: true },
    });

    let distributedCount = 0;

    for (const user of users) {
      // Stop if we run out of slots during processing
      if (distributedCount >= remainingSlots) break;

      await prisma.$transaction(async tx => {
        // Check inside tx for safety
        const existing = await tx.userRewardCampaign.findUnique({
          where: { userId_campaignId: { userId: user.id, campaignId } },
        });

        if (existing) return;

        // Atomic increment
        const updateRes = await tx.rewardCampaign.updateMany({
          where: {
            id: campaignId,
            currentParticipants: { lt: max },
          },
          data: { currentParticipants: { increment: 1 } },
        });

        if (updateRes.count === 0) return; // Limit hit by someone else

        await tx.userRewardCampaign.create({
          data: {
            userId: user.id,
            campaignId,
            status: UserRewardStatus.COMPLETED,
            startDate: new Date(),
            endDate: new Date(),
          },
        });

        if (campaign.rewards) {
          await grantReward(tx, user.id, campaign.rewards);
        }

        distributedCount++;
      });

      // Notification for backfilled user
      try {
        await sendNotificationEvent({
          userId: user.id,
          topic: NotificationTopic.SYSTEM,
          templateKey: 'campaign_reward_granted',
          data: {
            campaignName: campaign.name,
            rewardType: 'FIRST_N_USERS',
          },
        });
      } catch (e) {
        logger.warn('reward.backfill.notification_failed', { userId: user.id, error: e });
      }
    }

    logger.info('reward.backfill.completed', { campaignId, distributedCount });
  } catch (error) {
    logger.error('reward.backfill.error', { campaignId, error });
  }
};

export const handleRewardEvent = async (payload: RewardEventPayload) => {
  try {
    logger.debug('reward.event.handle.start', { payload });

    if (payload.type === 'USER_CREATED') {
      await handleUserCreated(payload.userId);
      return;
    }

    const targetTaskType = EVENT_TO_TASK_TYPE[payload.type];

    if (!targetTaskType) {
      logger.debug('reward.event.unhandled_type_mapping', { type: payload.type });
      return;
    }

    await processRewardTask(payload.userId, targetTaskType, payload);

    logger.debug('reward.event.handle.success', { payload });
  } catch (error) {
    // `UnrecoverableError` BullMQ'ya "yeniden deneme" der; sarmalanırsa o
    // anlam kaybolur ve iş boşuna beş kez koşar.
    if (error instanceof HttpError || error instanceof UnrecoverableError) throw error;
    throw prismaProblems(error, 'RewardEvent');
  }
};

const handleUserCreated = async (userId: string) => {
  // MİSAFİR S3 kapısı + B5 — misafirde ÜÇ musluk birden atlanır:
  //  - createUserRewardCampaignForUser (B5): kampanya ilerlemesi
  //    processRewardTask ile kullanıcı TALEBİ OLMADAN P1X basar; her yeni
  //    anonim kimlik bu musluğu yeniden açardı. (R2 "ortak kontenjan
  //    tüketmez" doğrulaması doğruydu ama soruyu daraltıyordu — B5 kararı
  //    bağlayıcı: kampanya bağlama anında açılır.)
  //  - checkAndGrantFirstNUsersReward: e-postaya hiç bakmaz, slotu atomik
  //    tüketir ve GERİ ALMAZ → misafir açılışı 10.000'lik kontenjanı yakardı.
  //  - tryGrantEarlyUserReward: email null olduğu için zaten kendi kapısında
  //    dönerdi; açık atlama NİYETİ belgeler.
  // İkisi de ancak kalıcı kimliğe bağlanınca açılır (handleGuestLinked).
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isGuest: true },
  });
  // 🔴 KULLANICI YOKSA "MİSAFİR DEĞİL" DEĞİLDİR (2026-09-26).
  // `user?.isGuest === true` null'da false döner ve var olmayan bir hesap
  // için kampanya satırı (UserRewardCampaign_userId_fkey), first-N slotu ve
  // erken kullanıcı ödülü yolları açılıyordu. Olay kullanıcı COMMIT
  // edildikten SONRA atılır: satır yoksa ya silinmiştir ya da olay başka bir
  // ortamın veritabanına aittir (yerelde ölçüldü: test fikstürleri ortak
  // kuyruktan dev worker'a düşüyordu). Yeniden deneme bunu düzeltmez ⇒
  // hiçbir şey yazılmaz, iş sebebiyle BAŞARISIZ olur ve yeniden denenmez.
  // Test: `tests/reward/olmayan-kullanici-olayi.test.ts`.
  if (!user) {
    throw new UnrecoverableError(`USER_NOT_FOUND: USER_CREATED for ${userId} has no user row; nothing granted`);
  }
  if (user.isGuest === true) {
    // Karşılama bildirimi misafire AYNEN gider (tam oyuncu muamelesi);
    // parasal musluklar bağlanma anını bekler (handleGuestLinked).
    logger.info('reward.userCreated.guest_quota_paths_skipped', { userId });
  } else {
    await createUserRewardCampaignForUser(userId);

    await checkAndGrantFirstNUsersReward(userId);

    await tryGrantEarlyUserReward(userId);
  }

  await sendNotificationEvent({
    userId,
    topic: NotificationTopic.SYSTEM,
    templateKey: 'daily_reward_welcome',
  });
};

/**
 * MİSAFİR S3 (§2.2 adım 3) — kalıcı kimliğe bağlanma anı: yaratılışta
 * atlanan iki kontenjan yolu TAM BURADA açılır. Çağıran (linkGuestAccount)
 * updateMany count===1 garantisiyle çağırır → çift ödül yapısal imkânsız;
 * yine de her iki fonksiyon kendi idempotency'sini taşır (early-user
 * self-heal + firstN unique).
 */
export const handleGuestLinked = async (userId: string) => {
  // B5: kampanya da bağlanma anında açılır — misafirken atlanmıştı.
  await createUserRewardCampaignForUser(userId);

  await checkAndGrantFirstNUsersReward(userId);

  await tryGrantEarlyUserReward(userId);
};

const processRewardTask = async (
  userId: string,
  requiredTaskType: RewardTaskType,
  payload: any,
) => {
  const now = new Date();
  const today = startOfUtcDay(now);

  const userCampaign = await prisma.userRewardCampaign.findFirst({
    where: {
      userId,
      status: UserRewardStatus.ACTIVE,
      startDate: { lte: today },
      endDate: { gte: today },
    },
  });

  if (!userCampaign) {
    // X373 (2026-11-17): yeniden deneme YALNIZ gerçek yarışta. Kampanya satırı
    // hiçbir yeniden denemeyle doğmayacaksa iş hatasız kapanır, iz bırakır.
    const neden = await kampanyaninYoklukNedeni(userId);
    if (neden) {
      logger.warn('reward.process.no_campaign_for_user', {
        userId,
        taskType: requiredTaskType,
        reason: neden,
        not: 'ödül yazılmadı — yeniden deneme bu satırı doğurmaz',
      });
      return;
    }
    logger.debug('reward.process.skip_no_active_campaign', { userId });
    throw new Error('User campaign not found yet, retrying...');
  }

  const progress = await prisma.userRewardProgress.findFirst({
    where: {
      userId,
      campaignId: userCampaign.campaignId,
      date: today,
    },
  });

  if (!progress) {
    logger.warn('reward.process.no_progress_for_today', { userId, today });
    return;
  }

  if (progress.completedAt || progress.claimedAt) {
    return;
  }

  const task = await prisma.rewardDailyTask.findFirst({
    where: {
      campaignId: userCampaign.campaignId,
      dayIndex: progress.dayIndex,
    },
  });

  if (!task) {
    logger.warn('reward.process.no_task_defined', {
      campaignId: userCampaign.campaignId,
      dayIndex: progress.dayIndex,
    });
    return;
  }

  if (task.taskType !== requiredTaskType) {
    logger.debug('reward.process.task_mismatch', {
      todayTask: task.taskType,
      eventTriggered: requiredTaskType,
    });
    return;
  }

  const handler = REWARD_TASK_STRATEGIES[task.taskType];

  if (!handler) {
    logger.error(`Strategy handler not found for type: ${task.taskType}`);
    return;
  }

  // ⚠ `taskParams` veritabanından `JsonValue` olarak gelir — dize, dizi ya da
  // null olabilir. CAST İLE SUSTURULMAZ ([[feedback_cast_iddiadir]]: `as`
  // denetlemez, sustur*ur*); önce ŞEKLİ denetlenir, sonra daraltılır.
  // Şekil tutmuyorsa `undefined` geçilir ve handler kendi varsayılanını
  // kullanır — bozuk bir parametre, görevi sessizce imkânsız kılmaz.
  const ham = task.taskParams;
  const params: RewardTaskParams | undefined =
    ham && typeof ham === 'object' && !Array.isArray(ham)
      ? (ham as RewardTaskParams)
      : undefined;

  const isSuccess = await handler(userId, payload, params);

  if (!isSuccess) {
    return;
  }

  const rewardAmount = task.rewardUsd as Prisma.Decimal;

  // 🔴 TAZE OKUMA BİR KİLİT DEĞİL, BİR TEMENNİDİR (2026-08-22)
  //
  // Bu blok `findUnique` ile transaction İÇİNDE taze okuyup `claimedAt`e
  // bakıyor, sonra `update({ where: { id } })` ile KOŞULSUZ yazıyordu.
  // `findUnique` kilit ALMAZ: PostgreSQL READ COMMITTED'da iki eşzamanlı
  // transaction ikisi de `claimedAt: null` görür, ikisi de update eder,
  // ikisi de `depositFunds` yapar ⇒ AYNI ÖDÜL İKİ KEZ ÖDENİR.
  //
  // ⚠ VE YOL CANLI: `handleRewardEvent` → `workers/reward.worker.ts` ve o
  // worker **`concurrency: 10`** ile koşuyor. Aynı kullanıcının iki ödül
  // olayı gerçekten paralel işlenebilir; bu bir "teorik yarış" değil.
  //
  // ⚠ Bu, aynı turda kapatılan `processBulkClose` ve `harvestOpenProfits`
  // kusurlarının ÜÇÜNCÜ örneği — üçünde de kapı okumada, yazım koşulsuzdu.
  //
  // Düzeltme aynı: yüklemi YAZIMIN İÇİNE koy. `updateMany` + `claimedAt: null`
  // atomiktir (satır kilidi + koşul tek işlemde); `count === 0` ise başkası
  // önce davranmıştır ve ödeme YAPILMAZ.
  await prisma.$transaction(async tx => {
    const kazanan = await tx.userRewardProgress.updateMany({
      where: {
        id: progress.id,
        claimedAt: null,
        completedAt: null,
      },
      data: {
        taskCompleted: true,
        completedAt: new Date(),
        claimedAt: new Date(),
        claimedAmountUsd: rewardAmount,
      },
    });

    if (kazanan.count === 0) {
      // Başka bir iş (paralel worker · yeniden deneme) zaten ödedi.
      // Sessiz geçilmez — sayılabilir olsun diye loglanır.
      logger.warn('reward.process.alreadyClaimed', {
        userId,
        progressId: progress.id,
        dayIndex: progress.dayIndex,
        not: 'ödeme YAPILMADI — çift ödeme kapısı tuttu',
      });
      return;
    }

    await depositFunds(
      tx,
      {
        userId,
        amount: rewardAmount,
      },
      {
        type: MemoryCoreTransactionType.REWARD,
        referenceType: 'DAILY_REWARD_CLAIM',
        description: `Daily reward claimed (day ${progress.dayIndex})`,
      },
    );
  });

  logger.info('reward.process.success', {
    userId,
    dayIndex: progress.dayIndex,
    amount: rewardAmount.toString(),
    taskType: task.taskType,
  });

  // Görev başarıyla tamamlandıktan sonra claim bildirimi gönder
  await sendNotificationEvent({
    userId,
    topic: NotificationTopic.SYSTEM,
    templateKey: 'daily_reward_claim',
    data: {
      dayIndex: String(progress.dayIndex),
      amountUsd: rewardAmount.toString(),
    },
  });
};

/**
 * X373 (2026-11-17) — bugün geçerli kampanya satırı yokken: YARIŞ mı, YOKLUK mu?
 *
 * Görülen (yerel canlı worker, 11-16/17): 7 günlük penceresi 11-07'de bitmiş
 * test hesabının her emri `User campaign not found yet, retrying...` ile beş
 * kez 500 sınıfı hata verip düşüyordu; başarılı tek ödül işi yoktu. Resmi
 * CH'de de aynı (`7dd13280`): üretimde penceresi biten HER kullanıcı.
 *
 * Yeniden denemenin tek gerekçesi: `USER_CREATED` işi kampanya satırını
 * worker'da (concurrency 10) AYRI bir işte açar; aynı kullanıcının ilk olayı
 * ondan önce koşabilir. Satırı açan tek fonksiyon
 * `createUserRewardCampaignForUser`, iki çağıranı var: `handleUserCreated`
 * (misafir değilse) ve `handleGuestLinked` (bağlanma anında, istek içinde
 * beklenerek). Buna göre satır yeniden denemeyle ANCAK şu hâlde doğabilir:
 * kullanıcı var · misafir değil · aktif NEW_USER_DAILY kampanya var · kişinin
 * hiç NEW_USER_DAILY satırı yok · VE satırı açacak yol henüz bitmemiş olabilir.
 * Öteki her hâlin nedeni döner (null = yarış).
 *
 * «Yol bitmemiş olabilir» (X373 ek, 11-17): `USER_CREATED` işi (sabit kimlikli,
 * `userCreatedJobId`) kuyrukta bekliyor/koşuyor/yeniden denemede — ya da kişi
 * yeniden deneme ufku (`YENIDEN_DENEME_UFKU_MS`, kuyruk ayarından) içinde
 * doğdu/bağlandı (`linkedAt ?? createdAt`; kimliksiz eski işler ve bağlanma
 * isteğindeki `updateMany` → `handleGuestLinked` arası). İkisi de değilse yol
 * koşmuş ve satır açmamıştır (kişi kampanyadan önce doğdu): `SIGNUP_PATH_DONE`.
 */
export type KampanyaYoklukNedeni =
  | 'CAMPAIGN_WINDOW_CLOSED'
  | 'USER_NOT_FOUND'
  | 'GUEST'
  | 'NO_ACTIVE_CAMPAIGN'
  | 'SIGNUP_PATH_DONE';

export const kampanyaninYoklukNedeni = async (
  userId: string,
): Promise<KampanyaYoklukNedeni | null> => {
  // Satır açma yolu bu kullanıcı için zaten koştu (satır kişi başına bir kez
  // açılır); bugün geçerli değilse pencere bitmiş ya da kapanmıştır.
  const gunlukSatiri = await prisma.userRewardCampaign.count({
    where: { userId, campaign: { type: RewardCampaignType.NEW_USER_DAILY } },
  });
  if (gunlukSatiri > 0) return 'CAMPAIGN_WINDOW_CLOSED';

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isGuest: true, createdAt: true, linkedAt: true },
  });
  if (!user) return 'USER_NOT_FOUND';
  if (user.isGuest === true) return 'GUEST';

  if (!(await findActiveNewUserRewardCampaign())) return 'NO_ACTIVE_CAMPAIGN';

  const dogum = (user.linkedAt ?? user.createdAt).getTime();
  if (Date.now() - dogum <= YENIDEN_DENEME_UFKU_MS) return null;
  if (await userCreatedIsiSuruyorMu(userId)) return null;

  return 'SIGNUP_PATH_DONE';
};

const startOfUtcDay = (d: Date) => {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
