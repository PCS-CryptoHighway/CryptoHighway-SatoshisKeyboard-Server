import prisma from '../../core/config/db';
import admin from '../../core/config/firebase';
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';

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
