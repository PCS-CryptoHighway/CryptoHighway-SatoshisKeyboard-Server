import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { restoreSubscription } from './subscription-restore.service';

export const restoreSubscriptionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subscription = await restoreSubscription(req.body);
    res.status(200).json({ data: subscription });
  } catch (error) {
    next(error);
  }
};
