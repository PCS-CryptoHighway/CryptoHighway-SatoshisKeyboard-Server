import prisma from '../../core/config/db';
import admin from '../../core/config/firebase';
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { ACTIVE_MISSION_WORKER_HEARTBEAT_KEY } from '../../workers/activeMission.worker';
import { LIQUIDATION_WATCHER_HEARTBEAT_KEY } from '../leverage/activeMission/liquidation.watcher';

const HEARTBEAT_STALE_MS = 15_000;

async function checkHeartbeat(key: string) {
  try {
    const raw = await redisClient.get(key);
    if (!raw) return { ok: false, status: 'missing' as const };
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return { ok: false, status: 'missing' as const };
    const age = Date.now() - ts;
    if (age > HEARTBEAT_STALE_MS) {
      return { ok: false, status: 'stale' as const, ageMs: age };
    }
    return { ok: true, status: 'alive' as const, ageMs: age };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error' as const };
  }
}

export const checkActiveMissionWorker = () =>
  checkHeartbeat(ACTIVE_MISSION_WORKER_HEARTBEAT_KEY);
export const checkLiquidationWatcher = () =>
  checkHeartbeat(LIQUIDATION_WATCHER_HEARTBEAT_KEY);

export async function checkDb() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, status: 'ok' };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error', error };
  }
}

export async function checkFirebaseAdmin() {
  try {
    await admin.auth().listUsers(1);
    return { ok: true, status: 'ok' };
  } catch (error) {
    logger.error(error as Error);
    return { ok: false, status: 'error', error };
  }
}

export async function checkRedis() {
  try {
    const ok = (await redisClient.ping()) === 'PONG';
    return { ok, status: ok };
  } catch (error) {
    logger.error(error);
    return { ok: false, status: 'error', error };
  }
}
