import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listItemRequestSchema } from '../../../core/types/schema';
import { getNotificationsDeliveryList } from '../../notification/delivery/delivery.service';
import {
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadNotificationCount,
} from '../../notification/delivery/delivery.service';

//TODO: görüntülenen bildirimleri işaretleme yazılacak
//TODO: Testler yazılacak

export const getUserNotificationsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    // X309 · KARAR 166 K2: zil okuyanın o istekteki dilinde (Accept-Language → req.locale).
    const result = await getNotificationsDeliveryList(query, req.locale);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const markNotificationAsReadHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const result = await markNotificationAsRead(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const markAllNotificationsAsReadHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await markAllNotificationsAsRead();
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getUnreadNotificationCountHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getUnreadNotificationCount();
    res.status(200).json({data: result});
  } catch (error) {
    next(error);
  }
};
