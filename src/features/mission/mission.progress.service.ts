import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { Prisma } from '@prisma/client';

const XP_EXECUTE = 10;
const XP_REACTION = 3;

const STREAK_LEVEL_2 = 316;
const STREAK_LEVEL_3 = 640;
const PAID_TIER_RECOVERY_STREAK = 14;

/**
 * OmegatsuMaster pasifinin streak versiyonu:
 * Streak günü = Omegatsu fazı sırasında her tap'in combo çarpanı (max(1, streakDays)).
 *
 * Uygulandığı yer: lfa.redis.ts processBiologicalInput → comboMultiplier = 10n × streakMul.
 * Drop rate'e DOĞRUDAN etkisi yok; combo amplification yoluyla dolaylı.
 *
 * Streak 0 → ×1 (baseline, no amplification)
 * Streak 5 → ×5 per tap during Omegatsu (Normal +1 → +5×10=+50 combo)
 * Streak 100 → ×100 per tap (Normal +1 → +1000 combo)
 */
export const computeStreakOmegatsuMultiplier = (currentStreak: number): number =>
  Math.max(1, currentStreak);

/**
 * Günlük streak bonus P1X — sadece o günün ilk chain'inde verilir.
 * Formül: `streakDays × DAILY_STREAK_P1X_PER_DAY`.
 * Streak 1 → 1.000 P1X, Streak 10 → 10.000, Streak 100 → 100.000.
 * Sonraki chain'lerde aynı gün tekrar verilmez (idempotent: lastActiveDate=today guard).
 */
export const DAILY_STREAK_P1X_PER_DAY = 1000;

export const computeDailyStreakP1xReward = (streakDays: number): string =>
  Math.max(0, streakDays * DAILY_STREAK_P1X_PER_DAY).toString();

const getToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

export const getOrCreateProgress = async (userId: string) => {
  return prisma.userMissionProgress.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
};

export const computeLevel = (progress: {
  currentStreak: number;
  paidTier: number;
}): number => {
  const { currentStreak, paidTier } = progress;

  // Paid tier with recovery streak
  if (paidTier === 3 && currentStreak >= PAID_TIER_RECOVERY_STREAK) return 3;
  if (paidTier === 2 && currentStreak >= PAID_TIER_RECOVERY_STREAK) return 2;

  // Free streak-based levels
  if (currentStreak >= STREAK_LEVEL_3) return 3;
  if (currentStreak >= STREAK_LEVEL_2) return 2;

  return 1;
};

export interface RecordActivityResult {
  progress: Awaited<ReturnType<typeof getOrCreateProgress>>;
  /// O günün ilk chain'inde verilen P1X bonusu (string Decimal). "0" = no reward.
  dailyP1xReward: string;
  /// Bu chain o UTC günün ilki miydi?
  isFirstChainOfDay: boolean;
}

/**
 * @param peakAps Bu Omegatsu'nun peak APS'i. `bestPeakAps` ile karşılaştırılır,
 *   daha yüksekse güncellenir. Effort metriği — Streak page'de gösterilir.
 */
export const recordActivity = async (
  userId: string,
  type: 'EXECUTE' | 'REACTION',
  peakAps: number = 0,
): Promise<RecordActivityResult> => {
  const today = getToday();
  const xpGain = type === 'EXECUTE' ? XP_EXECUTE : XP_REACTION;

  const progress = await getOrCreateProgress(userId);

  const rawLastActive = progress.lastActiveDate;
  // Normalize lastActive to UTC midnight to ensure consistent date comparison
  const lastActive = rawLastActive
    ? new Date(Date.UTC(rawLastActive.getUTCFullYear(), rawLastActive.getUTCMonth(), rawLastActive.getUTCDate()))
    : null;
  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);

  let newStreak: number;
  let streakBroken = false;
  let isFirstChainOfDay = false;
  if (lastActive && lastActive.getTime() === today.getTime()) {
    // Already recorded today — no streak change, NOT first chain of day
    newStreak = progress.currentStreak;
  } else if (lastActive && lastActive.getTime() === yesterday.getTime()) {
    // Consecutive day — increment, FIRST chain of day
    newStreak = progress.currentStreak + 1;
    isFirstChainOfDay = type === 'EXECUTE';
  } else {
    // Streak broken or first activity — start at 1, FIRST chain of day
    newStreak = 1;
    streakBroken = lastActive !== null; // first-time değil, gerçek kırılma
    isFirstChainOfDay = type === 'EXECUTE';
  }

  // Chain count: EXECUTE başına +1 (her Omegatsu = 1 chain).
  // Streak kırılırsa chain 1'e reset (yeni streak'in ilk chain'i bu).
  // Aynı günün birden fazla chain'i de sayılır.
  let newChainCount: number;
  if (type === 'EXECUTE') {
    if (streakBroken) {
      newChainCount = 1; // chain zinciri yeniden başlıyor
    } else {
      newChainCount = progress.currentChainCount + 1;
    }
  } else {
    newChainCount = progress.currentChainCount;
  }
  const newLongestChain = Math.max(progress.longestChainCount, newChainCount);

  const newXp = progress.signalXp + xpGain;
  const newLongest = Math.max(progress.longestStreak, newStreak);
  const newLevel = computeLevel({ currentStreak: newStreak, paidTier: progress.paidTier });
  // Effort metriği: bu Omegatsu'nun peak APS'i mevcut bestPeakAps'i geçtiyse güncelle.
  const newBestPeakAps = peakAps > 0 ? Math.max(progress.bestPeakAps, peakAps) : progress.bestPeakAps;

  const updated = await prisma.userMissionProgress.update({
    where: { userId },
    data: {
      currentStreak: newStreak,
      longestStreak: newLongest,
      lastActiveDate: today,
      signalXp: newXp,
      signalLevel: newLevel,
      currentChainCount: newChainCount,
      longestChainCount: newLongestChain,
      bestPeakAps: newBestPeakAps,
      ...(type === 'EXECUTE' ? { totalExecutions: { increment: 1 } } : {}),
    },
  });

  // Daily streak P1X reward — sadece o günün ilk chain'inde grant.
  // Formül: newStreak × 1000 P1X. MemoryCore.p1xBalance + Pool(MAIN) ikisi de increment.
  let dailyP1xReward = '0';
  if (isFirstChainOfDay) {
    dailyP1xReward = computeDailyStreakP1xReward(newStreak);
    if (dailyP1xReward !== '0') {
      try {
        const rewardDecimal = new Prisma.Decimal(dailyP1xReward);
        const mc = await prisma.memoryCore.findUnique({ where: { userId } });
        if (mc) {
          await prisma.memoryCore.update({
            where: { id: mc.id },
            data: { p1xBalance: { increment: rewardDecimal } },
          });
          await prisma.memoryCorePoolBalance.upsert({
            where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
            update: { p1xBalance: { increment: rewardDecimal } },
            create: { memoryCoreId: mc.id, pool: 'MAIN', p1xBalance: rewardDecimal },
          });
          logger.info('streak.dailyReward.granted', {
            userId,
            streak: newStreak,
            p1xReward: dailyP1xReward,
          });
        } else {
          logger.warn('streak.dailyReward.memoryCoreMissing', { userId });
          dailyP1xReward = '0';
        }
      } catch (err) {
        logger.error('streak.dailyReward.grantFailed', { userId, err });
        dailyP1xReward = '0';
      }
    }
  }

  logger.debug('signal.progress.recorded', {
    userId,
    type,
    streak: newStreak,
    chain: newChainCount,
    xp: newXp,
    level: newLevel,
    isFirstChainOfDay,
    dailyP1xReward,
  });

  return { progress: updated, dailyP1xReward, isFirstChainOfDay };
};

export const resetStreak = async (userId: string) => {
  const progress = await getOrCreateProgress(userId);
  const newLevel = computeLevel({ currentStreak: 0, paidTier: progress.paidTier });

  return prisma.userMissionProgress.update({
    where: { userId },
    data: {
      currentStreak: 0,
      signalLevel: newLevel,
    },
  });
};

export const getProgress = async (userId: string) => {
  const progress = await getOrCreateProgress(userId);
  return {
    currentStreak: progress.currentStreak,
    longestStreak: progress.longestStreak,
    totalExecutions: progress.totalExecutions,
    signalLevel: progress.signalLevel,
    signalXp: progress.signalXp,
    paidTier: progress.paidTier,
    lastActiveDate: progress.lastActiveDate,
    currentChainCount: progress.currentChainCount,
    longestChainCount: progress.longestChainCount,
    // OmegatsuMaster-style: streak günü = Omegatsu fazı combo çarpanı (max(1, streak)).
    // UI'da "×N" rozet olarak gösterilir; lfa.redis.ts per-tap apply eder.
    omegatsuComboMultiplier: computeStreakOmegatsuMultiplier(progress.currentStreak),
    // Effort metriği: tüm zamanların en yüksek peak APS değeri (Streak page "EFFORT" tile).
    bestPeakAps: progress.bestPeakAps,
  };
};
