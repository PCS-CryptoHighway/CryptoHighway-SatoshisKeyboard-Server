import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  createRewardConfigSchema,
  manualDistributionSchema,
  listDistributionsSchema,
  updateRewardConfigSchema,
} from './leaderboard.reward.schema';
import {
  createRewardConfig,
  getRewardConfig,
  updateRewardConfig,
  distributeLeaderboardRewards,
  getAllRewardConfigs,
  listLeaderboardRewardDistributions,
} from './leaderboard.reward.service';
import { LeaderboardPeriodType } from '@prisma/client';

/**
 * Creates a new reward configuration for a leaderboard and period.
 */
export async function createRewardConfigHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { body } = createRewardConfigSchema.parse(req);
    const result = await createRewardConfig(body);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Updates an existing reward configuration.
 */
export async function updateRewardConfigHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { body, params } = updateRewardConfigSchema.parse(req);
    const result = await updateRewardConfig(params.id, body);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieves reward configuration for a specific leaderboard and period type.
 */
export async function getRewardConfigHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { leaderboardId, periodType } = req.query as {
      leaderboardId: string;
      periodType: string;
    };

    // Simple validation if needed, or rely on service null check
    if (!leaderboardId || !periodType) {
      return res.status(400).json({ error: 'leaderboardId and periodType are required' });
    }

    const result = await getRewardConfig(leaderboardId, periodType as LeaderboardPeriodType);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieves all reward configs with optional filtering.
 */
export async function getAllRewardConfigsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { leaderboardId, isActive } = req.query as {
      leaderboardId?: string;
      isActive?: string;
    };

    const filters: { leaderboardId?: string; isActive?: boolean } = {};
    if (leaderboardId) filters.leaderboardId = leaderboardId;
    if (isActive !== undefined) filters.isActive = isActive === 'true';

    const result = await getAllRewardConfigs(filters);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Manually triggers the distribution of rewards for a past period.
 * Currently synchronous, but should be used with caution for large datasets.
 */
export async function manualDistributionHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { body } = manualDistributionSchema.parse(req);
    // Asynchronously trigger distribution? OR await it?
    // For admin manual trigger, awaiting is usually fine if process is not huge.
    // If huge, we should offload to queue. For now, let's await.
    const result = await distributeLeaderboardRewards(
      body.leaderboardId,
      body.periodType,
      body.offsetDays,
    );
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Lists leaderboard reward distributions for admin inspection.
 */
export async function listDistributionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { query } = listDistributionsSchema.parse(req);

    const fromDate = query.from ? new Date(query.from) : undefined;
    const toDate = query.to ? new Date(query.to) : undefined;

    const result = await listLeaderboardRewardDistributions({
      leaderboardId: query.leaderboardId,
      periodType: query.periodType as LeaderboardPeriodType | undefined,
      from: fromDate,
      to: toDate,
    });

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}
