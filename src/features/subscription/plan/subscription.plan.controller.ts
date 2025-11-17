import { AuthRequest } from '../../../core/types/request';
import { NextFunction, Response } from 'express';
import { createSubscriptionPlan } from './subscription.plan.service';

export const createSubscriptionPlanHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subscriptionPlan = await createSubscriptionPlan(req.body);
    res.status(201).json({ data: subscriptionPlan });
  } catch (error) {
    next(error);
  }
};
