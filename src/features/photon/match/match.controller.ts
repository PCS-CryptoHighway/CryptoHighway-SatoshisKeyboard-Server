import { NextFunction, Response } from 'express';
import { createMatch, finishMatchAndSubmitScore } from './match.service';
import { AuthRequest } from '../../../core/types/request';

export const createMatchHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { roomId } = req.body;
    const userId = req.user?.uid || '';
    const command = { roomId, hostId: userId };
    const result = await createMatch(command);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const finishMatchAndSubmitScoreHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { score, reward } = req.body;
    const matchId = req.params.id;
    const userId = req.user?.uid || '';
    const command = { score, reward, hostId: userId, matchId };
    const result = await finishMatchAndSubmitScore(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
