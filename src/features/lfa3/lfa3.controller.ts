import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { claimLfa3, submitLfa3Score, getUserLfa3Stats } from './lfa3.service';
import { HttpError } from '../../core/types/error';
import { LeaderboardPeriodType } from '@prisma/client';

export const claimLfa3Handler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    const command = {
      userId,
      combo: req.body.combo,
    };
    await claimLfa3(command);
    res.status(200).json({ data: { success: true } });
  } catch (error) {
    next(error);
  }
};

export const submitLfa3ScoreHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    const { combo } = req.body;
    const command = {
      userId,
      combo,
    };
    await submitLfa3Score(command);
    res.status(200).json({ data: { success: true } });
  } catch (error) {
    next(error);
  }
};

export const getUserLfa3StatsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const { periodType } = req.query;
    const stats = await getUserLfa3Stats(userId, periodType as LeaderboardPeriodType);
    res.json({ data: stats });
  } catch (error) {
    next(error);
  }
};
