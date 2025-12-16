import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { getLeaderboard } from './leaderboard.service';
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
