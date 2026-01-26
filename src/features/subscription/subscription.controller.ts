import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  getUserActiveSubscription,
  getUserSubscriptions,
  processAppleWebhook,
  processGoogleWebhook,
} from './subscription.service';

/**
 * Kullanıcının aktif aboneliğini getirir
 */
export const getActiveSubscriptionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const ctx = req.secureContext;
    if (!ctx) {
      return res.status(401).json({ error: { message: 'Unauthorized' } });
    }

    const subscription = await getUserActiveSubscription(ctx.userId);
    res.status(200).json({ data: subscription });
  } catch (error) {
    next(error);
  }
};

/**
 * Kullanıcının tüm aboneliklerini getirir
 */
export const getUserSubscriptionsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const ctx = req.secureContext;
    if (!ctx) {
      return res.status(401).json({ error: { message: 'Unauthorized' } });
    }

    const subscriptions = await getUserSubscriptions(ctx.userId);
    res.status(200).json({ data: subscriptions });
  } catch (error) {
    next(error);
  }
};

/**
 * Apple webhook handler
 */
export const handleAppleWebhookHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await processAppleWebhook(req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * Google webhook handler
 */
export const handleGoogleWebhookHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await processGoogleWebhook(req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
