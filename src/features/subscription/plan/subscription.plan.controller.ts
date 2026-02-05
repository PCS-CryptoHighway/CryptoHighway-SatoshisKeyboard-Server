import { AuthRequest } from '../../../core/types/request';
import { NextFunction, Response } from 'express';
import { createSubscriptionPlan, getSubscriptionPlans } from './subscription.plan.service';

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

export const getSubscriptionPlansHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subscriptionPlans = await getSubscriptionPlans();
    res.status(200).json({ data: subscriptionPlans });
  } catch (error) {
    next(error);
  }
};
