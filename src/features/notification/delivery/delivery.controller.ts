import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listItemRequestSchema } from '../../../core/types/schema';
import { getNotificationsDeliveryList, deleteAllNotifications } from './delivery.service';

export const deleteAllNotificationsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await deleteAllNotifications();
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getNotificationsDeliveryListHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getNotificationsDeliveryList(query, req.locale); // admin görünümü ham kalır
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
