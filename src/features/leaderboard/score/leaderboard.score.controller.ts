import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listLeaderboardScore } from './leaderboard.score.service';
import { listItemRequestSchema } from '../../../core/types/schema';

export const listLeaderboardScoreHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listLeaderboardScore(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
