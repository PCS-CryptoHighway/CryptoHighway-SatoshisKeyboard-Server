import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { claimLfa, submitLfaScore } from './lfa.service';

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
    const { score } = req.body;
    const command = {
      userId,
      score,
    };
    await submitLfaScore(command);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};
