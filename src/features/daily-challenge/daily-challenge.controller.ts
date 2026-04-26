import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { getTodayChallenge } from './daily-challenge.service';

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
