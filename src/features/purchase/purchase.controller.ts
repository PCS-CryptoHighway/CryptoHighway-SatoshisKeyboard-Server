import { AuthRequest } from '../../core/types/request';
import { Response, NextFunction } from 'express';
import { getAllPurchases, purchase } from './purchase.service';
import { HttpError } from '../../core/types/error';
import { listItemRequestSchema } from '../../core/types/schema';

//TODO: production birleşmesinde önce migration test veritabanına uygulanması gerekiyor, store product topup ve caravan-item refactor edildi tablolar tamamen temizlenmeli

export const purchaseHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'unauthorized request');
    const result = await purchase({
      ...req.body,
      userId: userId,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getAllPurchasesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = listItemRequestSchema.parse({ query: req.query });
    const result = await getAllPurchases(parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
