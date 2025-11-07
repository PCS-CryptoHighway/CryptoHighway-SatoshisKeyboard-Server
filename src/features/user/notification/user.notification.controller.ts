import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listItemRequestSchema } from '../../../core/types/schema';
import { getUserNotifications } from './user.notification.service';
import { HttpError } from '../../../core/types/error';

//TODO: görüntülenen bildirimleri işaretleme yazılacak
//TODO: Testler yazılacak

export const getUserNotificationsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user?.uid) throw new HttpError(401, 'Unauthorized');
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getUserNotifications(query, req.user.uid);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
