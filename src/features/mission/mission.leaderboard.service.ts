import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { getExcludedRewardUserIds } from '../user/account-link.guard';

type LeaderboardEntry = {
  rank: number;
  userId: string;
  username: string | null;
  avatarUrl: string | null;
  value: number;
};

type LeaderboardResult = {
  data: LeaderboardEntry[];
  userRank: LeaderboardEntry | null;
};

/**
 * STREAK LEADERBOARD — "kim şu an en uzun canlı seride".
 *
 * ÜÇ ONARIM (2026-08-11 streak denetimi):
 *
 * 1. ÖLÇÜ. Eskiden `longestStreak` (tüm zamanların rekoru) sıralanıyordu.
 *    Serisi 300'de KIRILMIŞ bir oyuncu, 299'u HÂLÂ CANLI olan oyuncunun önünde
 *    sonsuza kadar duruyordu. The Reader'ın istediği "daily streak sıralaması"
 *    yaşayan seridir → birincil ölçü `currentStreak`. Rekor kaybolmuyor:
 *    eşitlik bozucu olarak kalıyor (uzun rekor, aynı seride önde başlar).
 *
 * 2. EŞİTLİK BOZUCU. `updatedAt: 'asc'` = EN BAYAT OYUNCU YUKARI. Lansmanda
 *    herkes 1 günlükken tahtanın tepesi "en uzun süredir dokunmayan"a göre
 *    diziliyordu. Yerine deterministik ve anlamlı sıra: currentStreak →
 *    longestStreak → userId.
 *
 * 3. BOT + MİSAFİR. Filtre HİÇ YOKTU; oysa botlar `recordActivity`'ye kadar
 *    gidiyor (bot.runner → handleLFAAction → lfa.socket → recordActivity) ve
 *    ödül tarafındaki emsal kural yazılı: "bot sıra da işgal etmemeli — yoksa
 *    insandan gerçek değer çalınır" (lfa-leaderboard-reward.worker).
 *    Dışlama kümesi bot ∪ misafir (account-link.guard).
 */
export const getStreakLeaderboard = async (
  userId: string,
  limit = 50,
): Promise<LeaderboardResult> => {
  try {
    // null = bot kimliği okunamadı (kalkan arızası) → filtre UYGULANMAZ.
    // Emsal kural: kalkan arızası oyunu durdurmaz, yalnız korumayı düşürür.
    const excluded = await getExcludedRewardUserIds();
    const excludeFilter =
      excluded && excluded.size > 0 ? { userId: { notIn: Array.from(excluded) } } : {};

    const topEntries = await prisma.userMissionProgress.findMany({
      where: { currentStreak: { gt: 0 }, ...excludeFilter },
      orderBy: [{ currentStreak: 'desc' }, { longestStreak: 'desc' }, { userId: 'asc' }],
      // #177: savunma — servis başka yerden çağrılsa da [1, 100].
      take: Math.min(Math.max(1, Math.floor(limit) || 50), 100),
      select: {
        userId: true,
        currentStreak: true,
        user: { select: { username: true, avatarUrl: true } },
      },
    });

    const data: LeaderboardEntry[] = topEntries.map((e, i) => ({
      rank: i + 1,
      userId: e.userId,
      username: e.user.username,
      avatarUrl: e.user.avatarUrl,
      value: e.currentStreak,
    }));

    const userRank = data.find(e => e.userId === userId) ?? (await getUserStreakRank(userId));

    return { data, userRank };
  } catch (error) {
    logger.error('leaderboard.streak.failed', { error });
    throw error;
  }
};

/**
 * Execute count leaderboard — top users by total executions.
 */
export const getExecutionLeaderboard = async (
  userId: string,
  limit = 50,
): Promise<LeaderboardResult> => {
  try {
    const topEntries = await prisma.userMissionProgress.findMany({
      where: { totalExecutions: { gt: 0 } },
      orderBy: [{ totalExecutions: 'desc' }, { updatedAt: 'asc' }],
      // #177: savunma — servis başka yerden çağrılsa da [1, 100].
      take: Math.min(Math.max(1, Math.floor(limit) || 50), 100),
      select: {
        userId: true,
        totalExecutions: true,
        user: { select: { username: true, avatarUrl: true } },
      },
    });

    const data: LeaderboardEntry[] = topEntries.map((e, i) => ({
      rank: i + 1,
      userId: e.userId,
      username: e.user.username,
      avatarUrl: e.user.avatarUrl,
      value: e.totalExecutions,
    }));

    const userRank = data.find(e => e.userId === userId) ?? await getUserExecutionRank(userId);

    return { data, userRank };
  } catch (error) {
    logger.error('leaderboard.execution.failed', { error });
    throw error;
  }
};

/**
 * If the user is not in the top N, compute their rank separately.
 */
/** Tahta ile AYNI ölçü ve AYNI dışlama kümesi — yoksa oyuncu kendini yanlış sırada görür. */
const getUserStreakRank = async (userId: string): Promise<LeaderboardEntry | null> => {
  const progress = await prisma.userMissionProgress.findUnique({
    where: { userId },
    select: {
      currentStreak: true,
      user: { select: { username: true, avatarUrl: true } },
    },
  });
  if (!progress || progress.currentStreak === 0) return null;

  const excluded = await getExcludedRewardUserIds();
  const excludeFilter =
    excluded && excluded.size > 0 ? { userId: { notIn: Array.from(excluded) } } : {};

  const rank = await prisma.userMissionProgress.count({
    where: { currentStreak: { gt: progress.currentStreak }, ...excludeFilter },
  });

  return {
    rank: rank + 1,
    userId,
    username: progress.user.username,
    avatarUrl: progress.user.avatarUrl,
    value: progress.currentStreak,
  };
};

const getUserExecutionRank = async (userId: string): Promise<LeaderboardEntry | null> => {
  const progress = await prisma.userMissionProgress.findUnique({
    where: { userId },
    select: {
      totalExecutions: true,
      user: { select: { username: true, avatarUrl: true } },
    },
  });
  if (!progress || progress.totalExecutions === 0) return null;

  const rank = await prisma.userMissionProgress.count({
    where: { totalExecutions: { gt: progress.totalExecutions } },
  });

  return {
    rank: rank + 1,
    userId,
    username: progress.user.username,
    avatarUrl: progress.user.avatarUrl,
    value: progress.totalExecutions,
  };
};
