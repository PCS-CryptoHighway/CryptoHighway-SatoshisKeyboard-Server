import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { purchaseSubscription } from './subscription-purchase.service';

export const purchaseSubscriptionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subscription = await purchaseSubscription(req.body);
    res.status(201).json({ data: subscription });
  } catch (error) {
    next(error);
  }
};

