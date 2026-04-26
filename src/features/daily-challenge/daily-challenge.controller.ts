import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  getTodayChallenge,
  getUserChallengeStatus,
  claimDailyReward,
} from './daily-challenge.service';

/**
 * GET /daily-challenge/today
 * Returns the modifier active for the current UTC day.
 */
export const getTodayChallengeHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = getTodayChallenge();
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /daily-challenge/status
 * Returns the user's progress vs today's target + claim eligibility.
 */
export const getUserChallengeStatusHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const result = await getUserChallengeStatus(userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /daily-challenge/claim
 * Verifies threshold met server-side → grants P1X reward.
 */
export const claimDailyRewardHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const result = await claimDailyReward(userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
