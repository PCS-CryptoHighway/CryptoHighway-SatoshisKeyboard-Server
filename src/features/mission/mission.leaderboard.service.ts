import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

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
 * Streak leaderboard — top users by longest streak.
 */
export const getStreakLeaderboard = async (
  userId: string,
  limit = 50,
): Promise<LeaderboardResult> => {
  try {
    const topEntries = await prisma.userMissionProgress.findMany({
      where: { longestStreak: { gt: 0 } },
      orderBy: [{ longestStreak: 'desc' }, { updatedAt: 'asc' }],
      take: limit,
      select: {
        userId: true,
        longestStreak: true,
        user: { select: { username: true, avatarUrl: true } },
      },
    });

    const data: LeaderboardEntry[] = topEntries.map((e, i) => ({
      rank: i + 1,
      userId: e.userId,
      username: e.user.username,
      avatarUrl: e.user.avatarUrl,
      value: e.longestStreak,
    }));

    const userRank = data.find(e => e.userId === userId) ?? await getUserStreakRank(userId);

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
      take: limit,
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
const getUserStreakRank = async (userId: string): Promise<LeaderboardEntry | null> => {
  const progress = await prisma.userMissionProgress.findUnique({
    where: { userId },
    select: {
      longestStreak: true,
      user: { select: { username: true, avatarUrl: true } },
    },
  });
  if (!progress || progress.longestStreak === 0) return null;

  const rank = await prisma.userMissionProgress.count({
    where: { longestStreak: { gt: progress.longestStreak } },
  });

  return {
    rank: rank + 1,
    userId,
    username: progress.user.username,
    avatarUrl: progress.user.avatarUrl,
    value: progress.longestStreak,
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
