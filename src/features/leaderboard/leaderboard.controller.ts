import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { getLeaderboard, getUserLeaderboardSummary } from './leaderboard.service';
import { listItemRequestSchema } from '../../core/types/schema';

export const getLeaderboardHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { title } = req.params;
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getLeaderboard(title, query);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getUserLeaderboardSummaryHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { title } = req.params;
    const userId = req.user?.uid;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    const result = await getUserLeaderboardSummary(title, userId);
    res.json(result);
  } catch (error) {
    next(error);
  }
};
