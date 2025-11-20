import { NextFunction } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { createMergefall, finishMergefall, submitMergefallScore } from './mergefall.service';
import { Response } from 'express';

export const createMergefallHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid!;
    const mergefall = await createMergefall({ userId });
    res.status(201).json({ data: mergefall });
  } catch (error) {
    next(error);
  }
};

export const submitMergefallScoreHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { tier } = req.body;
    const userId = req.user?.uid!;
    const id = req.params.id;
    const mergefall = await submitMergefallScore({ userId, mergefallId: id, tier });
    res.status(200).json({ data: mergefall });
  } catch (error) {
    next(error);
  }
};

export const finishMergefallHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid!;
    const id = req.params.id;
    const mergefall = await finishMergefall({ userId, mergefallId: id });
    res.status(200).json({ data: mergefall });
  } catch (error) {
    next(error);
  }
};
