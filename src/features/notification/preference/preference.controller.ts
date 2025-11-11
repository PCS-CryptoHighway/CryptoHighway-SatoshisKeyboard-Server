import { NextFunction, Response } from 'express';
import {
  createOrUpdateUserNotificationPreference,
  getUserNotificationPreference,
} from './preference.service';
import { AuthRequest } from '../../../core/types/request';
import { HttpError } from '../../../core/types/error';

//TODO: Testler yazılacak

export const createOrUpdateUserNotificationPreferenceHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createOrUpdateUserNotificationPreference({
      ...req.body,
      userId: req.user?.uid,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getUserNotificationPreferenceHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user?.uid) throw new HttpError(401, 'Unauthorized');
    const result = await getUserNotificationPreference(req.user.uid);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
