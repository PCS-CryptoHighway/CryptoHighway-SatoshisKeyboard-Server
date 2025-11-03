import { AuthRequest } from '../../core/types/request';
import { Response, NextFunction } from 'express';
import { purchase } from './purchase.service';
import { HttpError } from '../../core/types/error';
export const purchaseHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'unauthorized request');
    const result = await purchase({
      ...req.body,
      userId: userId,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
