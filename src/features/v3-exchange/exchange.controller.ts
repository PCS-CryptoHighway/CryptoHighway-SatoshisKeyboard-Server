import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { listObject, buyObject } from './exchange.service';

export const listObjectHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { userItemId, priceP1x } = req.body;
    const result = await listObject(req.user!.uid, userItemId, priceP1x);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const buyObjectHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await buyObject(req.user!.uid, req.params.orderId);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};
