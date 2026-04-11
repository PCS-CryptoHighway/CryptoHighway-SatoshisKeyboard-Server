import { Worker, Job } from 'bullmq';
import { bullmqConnection } from '../core/config/bullmq';
import { publisher } from '../core/config/redis';
import prisma from '../core/config/db';
import logger from '../core/config/logger';

const PANIC_KEY = 'P1X_SYSTEM_PANIC';
const BLACKLIST_PREFIX = 'LFA_BLACKLIST_';

type LfaJobData = {
  userId: string;
  timestamps: number[];
  combo: number;
  sessionId: string;
};

const isBot = (timestamps: number[]): boolean => {
  if (timestamps.length < 10) return false;

  const intervals: number[] = [];
  for (let i = 1; i < timestamps.length; i++) {
    intervals.push(timestamps[i] - timestamps[i - 1]);
  }

  const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const variance = intervals.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / intervals.length;
  const stdDev = Math.sqrt(variance);

  // Human taps have high variance; bots are suspiciously consistent
  return stdDev < 5; // < 5ms standard deviation = likely bot
};

const processLfaJob = async (job: Job<LfaJobData>) => {
  const { userId, timestamps, combo, sessionId } = job.data;

  // Check system panic
  const panic = await publisher.get(PANIC_KEY);
  if (panic === '1') {
    logger.warn('[LFA] PANIC active, rejecting job', { userId });
    return { status: 'PANIC', userId };
  }

  // Check personal blacklist
  const blacklisted = await publisher.get(`${BLACKLIST_PREFIX}${userId}`);
  if (blacklisted) {
    logger.warn('[LFA] user blacklisted', { userId });
    return { status: 'BLACKLISTED', userId };
  }

  // Anti-cheat: entropy validation
  if (isBot(timestamps)) {
    await publisher.set(`${BLACKLIST_PREFIX}${userId}`, '1', { EX: 60 * 60 * 24 }); // 24h ban
    logger.warn('[LFA] bot detected, blacklisting', { userId, sessionId });
    return { status: 'BOT_DETECTED', userId };
  }

  // Calculate M.R. (Mental Resistance) fatigue
  const mr = Math.max(0, 100 - timestamps.length * 0.1);

  // Record harvest
  const memoryCore = await prisma.memoryCore.findUnique({ where: { userId } });
  if (!memoryCore) return { status: 'NO_MEMORY_CORE', userId };

  await prisma.memoryCore.update({
    where: { userId },
    data: { p1xBalance: { increment: combo } },
  });

  logger.info('[LFA] harvest recorded', {
    userId,
    combo,
    mr: mr.toFixed(1),
    sessionId,
  });

  return { status: 'OK', userId, combo, mr };
};

export const startLfaWorker = () => {
  const worker = new Worker('lfa-harvest', processLfaJob, {
    connection: bullmqConnection,
    concurrency: 10,
  });

  worker.on('completed', (job) => {
    logger.debug(`[LFA] job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    logger.error(`[LFA] job ${job?.id} failed`, { err: String(err) });
  });

  logger.info('[LFA] worker started (concurrency: 10)');
  return worker;
};
