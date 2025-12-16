import { Queue } from 'bullmq';
import { bullmqConnection } from '../../core/config/bullmq';

export const LEADERBOARD_QUEUE_NAME = 'leaderboard_entry';

export type MineriftLeaderboardJob = {
  kind: 'MINERIFT';
  userId: string;
  roomId: string;
  scoreMs: number;
  scoredAt: string;
  rankInRoom: number;
  personalScore: number;
};

export type FightArenaLeaderboardJob = {
  kind: 'FIGHT_ARENA';
  userId: string;
  arenaId: string;
  finishedAt: string;
  didWin: boolean;
};

export type MergefallLeaderboardJob = {
  kind: 'MERGEFALL';
  userId: string;
  runId: string;
  finishedAt: string;
  score: number;
};

export type MarketLeaderboardJob = {
  kind: 'MARKET';
  userId: string;
  positionId: string;
  closedAt: string;
  pnlPercent: number;
};

export type LfaLeaderboardJob = {
  kind: 'LFA';
  userId: string;
  score: number;
  mr: number;
  scoredAt: string;
};

export type LeaderboardJobPayload =
  | MineriftLeaderboardJob
  | FightArenaLeaderboardJob
  | MergefallLeaderboardJob
  | MarketLeaderboardJob
  | LfaLeaderboardJob;

export const leaderboardQueue = new Queue<LeaderboardJobPayload>(LEADERBOARD_QUEUE_NAME, {
  connection: bullmqConnection,
});
