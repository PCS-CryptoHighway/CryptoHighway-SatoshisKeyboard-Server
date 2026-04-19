import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import logger from '../../core/config/logger';
import { getPnlStats, getUnifiedPnlStats } from './p1xelScore.service';
import { processDailyMemoryCoreSnapshots } from '../../jobs/memoryCore.job';
import { PnlPeriod } from './p1xelScore.types';

export const getPnlStatsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.uid;
    const stats = await getPnlStats(userId);
    res.json({ data: stats });
  } catch (error) {
    next(error);
  }
};

export const getUnifiedPnlStatsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user!.uid; // Firebase UID
    const period = (req.query.period as PnlPeriod) || '7d';

    // Validate period parameter
    const validPeriods: PnlPeriod[] = ['24h', '7d', '30d', 'all'];
    const finalPeriod = validPeriods.includes(period) ? period : '7d';

    const stats = await getUnifiedPnlStats(userId, finalPeriod);
    res.json({ data: stats });
  } catch (error) {
    next(error);
  }
};

export const triggerPortfolioSnapshotHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user!.uid;

    logger.info(`Manual Portfolio Snapshot triggered by Admin`, { userId });

    // Trigger the job logic
    // Running in background to avoid timeout if many users
    processDailyMemoryCoreSnapshots().catch(err => {
      logger.error('Manual Snapshot Job Failed', { error: err });
    });

    res.json({
      message: 'Portfolio snapshot job triggered successfully. It will run in the background.',
      initiatedBy: userId,
    });
  } catch (error) {
    next(error);
  }
};
