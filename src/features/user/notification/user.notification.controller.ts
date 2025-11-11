import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listItemRequestSchema } from '../../../core/types/schema';
import { getNotificationsDeliveryList } from '../../notification/delivery/delivery.service';

//TODO: görüntülenen bildirimleri işaretleme yazılacak
//TODO: Testler yazılacak

export const getUserNotificationsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getNotificationsDeliveryList(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
