import { NextFunction, Response } from 'express';
import { createLeaderboardConfig } from './leaderboard.config.service';
import { AuthRequest } from '../../../core/types/request';

//TODO: TESTLER  YAZILACAK

export const createLeaderboardConfigHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { name, strategy, rewardToken, sourceType, gameId, positionMode } = req.body;
    const command = { name, strategy, rewardToken, sourceType, gameId, positionMode };
    const result = await createLeaderboardConfig(command);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};
