import { AuthRequest } from '../../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  listUserSubscriptions,
  createUserSubscription,
  updateUserSubscription,
  cancelUserSubscription,
} from './user-subscription.service';
import { updateUserSubscriptionRequestSchema } from './user-subscription.schema';

export const listUserSubscriptionsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const subscriptions = await listUserSubscriptions(search);
    res.status(200).json({ data: subscriptions });
  } catch (error) {
    next(error);
  }
};

export const createUserSubscriptionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Date string'leri Date objesine çevir
    const body = {
      ...req.body,
      startsAt: req.body.startsAt ? new Date(req.body.startsAt) : undefined,
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : undefined,
    };
    const subscription = await createUserSubscription(body);
    res.status(201).json({ data: subscription });
  } catch (error) {
    next(error);
  }
};

export const updateUserSubscriptionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    // Date string'leri Date objesine çevir
    const body = {
      ...req.body,
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : undefined,
      cancelledAt: req.body.cancelledAt ? new Date(req.body.cancelledAt) : undefined,
    };
    const subscription = await updateUserSubscription({
      id,
      ...body,
    });
    res.status(200).json({ data: subscription });
  } catch (error) {
    next(error);
  }
};

export const cancelUserSubscriptionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const subscription = await cancelUserSubscription(id);
    res.status(200).json({ data: subscription });
  } catch (error) {
    next(error);
  }
};

