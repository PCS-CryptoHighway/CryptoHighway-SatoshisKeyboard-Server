import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { getUserLeaderboardStatistics } from './statistics.service';

export const getUserLeaderboardStatisticsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { title, userId } = req.params;
    const result = await getUserLeaderboardStatistics(title, userId);
    res.json(result);
  } catch (error) {
    next(error);
  }
};
