import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { claimLfa, submitLfaScore, getUserLfaStats } from './lfa.service';
import { HttpError } from '../../core/types/error';
import { LeaderboardPeriodType } from '@prisma/client';

export const claimLfaHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    const command = {
      userId,
      combo: req.body.combo,
    };
    await claimLfa(command);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const submitLfaScoreHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    const { score, mr } = req.body;
    const command = {
      userId,
      score,
      mr,
    };
    await submitLfaScore(command);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const getUserLfaStatsHandler = async (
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
    const stats = await getUserLfaStats(userId, periodType as LeaderboardPeriodType);
    res.json({ data: stats });
  } catch (error) {
    next(error);
  }
};
