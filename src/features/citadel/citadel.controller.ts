import { Request, Response, NextFunction } from 'express';
import { publisher } from '../../core/config/redis';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

const ADMIN_SECRET = process.env.ADMIN_SECRET || '';
const PANIC_KEY = 'P1X_SYSTEM_PANIC';

export const authenticateCitadel = (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!ADMIN_SECRET || token !== ADMIN_SECRET) {
    return res.status(401).json({ error: 'CITADEL-UPLINK-DENIED' });
  }
  next();
};

export const executeCommand = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { command } = req.body;

    switch (command) {
      case 'PANIC': {
        const current = await publisher.get(PANIC_KEY);
        const newState = current === '1' ? '0' : '1';
        await publisher.set(PANIC_KEY, newState);
        logger.warn(`[Citadel] PANIC toggled: ${newState === '1' ? 'ACTIVE' : 'CLEARED'}`);
        return res.json({ status: 'ok', panic: newState === '1' });
      }

      case 'FLUSH': {
        const keys = await publisher.keys('LFA_BLACKLIST_*');
        if (keys.length) await publisher.del(keys);
        logger.warn(`[Citadel] FLUSH: cleared ${keys.length} blacklist entries`);
        return res.json({ status: 'ok', cleared: keys.length });
      }

      case 'FORGE-EVENT': {
        const config = await prisma.refinementConfig.findFirst();
        if (!config) return res.status(404).json({ error: 'no_config' });

        const current = config.boostMaxPerAttempt;
        const newVal = current === 5 ? 20 : 5;
        await prisma.refinementConfig.update({
          where: { id: config.id },
          data: { boostMaxPerAttempt: newVal },
        });
        logger.warn(`[Citadel] FORGE-EVENT: boost ${current} → ${newVal}`);
        return res.json({ status: 'ok', boostMaxPerAttempt: newVal });
      }

      default:
        return res.status(400).json({ error: 'unknown_command' });
    }
  } catch (error) {
    next(error);
  }
};
