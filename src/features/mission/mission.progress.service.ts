import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

const XP_EXECUTE = 10;
const XP_REACTION = 3;

const STREAK_LEVEL_2 = 316;
const STREAK_LEVEL_3 = 640;
const PAID_TIER_RECOVERY_STREAK = 14;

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

export const recordActivity = async (
  userId: string,
  type: 'EXECUTE' | 'REACTION',
) => {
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
  if (lastActive && lastActive.getTime() === today.getTime()) {
    // Already recorded today — no streak change
    newStreak = progress.currentStreak;
  } else if (lastActive && lastActive.getTime() === yesterday.getTime()) {
    // Consecutive day — increment
    newStreak = progress.currentStreak + 1;
  } else {
    // Streak broken or first activity — start at 1
    newStreak = 1;
  }

  const newXp = progress.signalXp + xpGain;
  const newLongest = Math.max(progress.longestStreak, newStreak);
  const newLevel = computeLevel({ currentStreak: newStreak, paidTier: progress.paidTier });

  const updated = await prisma.userMissionProgress.update({
    where: { userId },
    data: {
      currentStreak: newStreak,
      longestStreak: newLongest,
      lastActiveDate: today,
      signalXp: newXp,
      signalLevel: newLevel,
      ...(type === 'EXECUTE' ? { totalExecutions: { increment: 1 } } : {}),
    },
  });

  logger.debug('signal.progress.recorded', {
    userId,
    type,
    streak: newStreak,
    xp: newXp,
    level: newLevel,
  });

  return updated;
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
  };
};
