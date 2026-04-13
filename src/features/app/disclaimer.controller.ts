import { Request, Response, NextFunction } from 'express';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import {
  DEFAULT_DISCLAIMERS,
  DISCLAIMER_CONFIG_KEY,
  DisclaimerPayload,
} from './disclaimer.config';

/**
 * GET /app-disclaimer
 *
 * Public endpoint (no auth required).
 * Returns the active disclaimer texts that the client must display.
 *
 * Priority:
 *   1. Dynamic override stored in `Configuration` table under key `app_disclaimer`.
 *   2. Static fallback from `disclaimer.config.ts`.
 */
export const getDisclaimerHandler = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Attempt dynamic override from DB
    const row = await prisma.configuration.findUnique({
      where: { key: DISCLAIMER_CONFIG_KEY },
    });

    if (row?.data && typeof row.data === 'object') {
      logger.debug('disclaimer.dynamic_hit', { key: DISCLAIMER_CONFIG_KEY });
      const payload = row.data as unknown as DisclaimerPayload;
      return res.status(200).json({ data: payload });
    }

    // Fallback to static defaults
    logger.debug('disclaimer.static_fallback');
    return res.status(200).json({ data: DEFAULT_DISCLAIMERS });
  } catch (error) {
    next(error);
  }
};
