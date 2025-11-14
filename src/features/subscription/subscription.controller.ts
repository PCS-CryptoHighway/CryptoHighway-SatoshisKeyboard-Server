import { NextFunction, Request, Response } from 'express';
import { processAppleWebhook, processGoogleWebhook } from './subscription.service';

// TESTLER YAZILACAK VE TEST EDİLECEK

export const handleAppleWebhookHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await processAppleWebhook(req.body);
    res.status(200).json({ status: 'received' });
  } catch (error) {
    next(error);
  }
};

export const handleGoogleWebhookHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await processGoogleWebhook(req.body);
    res.status(200).json({ status: 'received' });
  } catch (error) {
    next(error);
  }
};
