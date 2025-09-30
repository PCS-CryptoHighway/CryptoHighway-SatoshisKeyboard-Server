import { AuthRequest } from '../../../core/types/request';
import { NextFunction, Response } from 'express';
import { listStoreSale } from '../../store/sale/store.sale.service';
import { listItemRequestSchema } from '../../../core/types/schema';
import { HttpError } from '../../../core/types/error';
import { listStoreItem } from '../../store/item/store.item.service';
import { listUserStoreItemBids } from './user.store.service';

// Kullanıcının store satışlarını listeler
export const listUserStoreSalesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }

    const rawQuery = { ...req.query, query: `sellerId==${userId}` };
    const parsed = listItemRequestSchema.parse({ query: rawQuery });

    const result = await listStoreSale(parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

// Kullanıcının store satın almalarını listeler
export const listUserStorePurchasesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const rawQuery = { ...req.query, query: `buyerId==${userId}` };
    const parsed = listItemRequestSchema.parse({ query: rawQuery });
    const result = await listStoreSale(parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

// Kullanıcının store item'larını listeler
export const listUserStoreItemsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const rawQuery = { ...req.query, query: `sellerId==${userId}` };
    const parsed = listItemRequestSchema.parse({ query: rawQuery });
    const result = await listStoreItem(parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

// Kullanıcının mağazadaki itemlerine yapılan teklifleri listeler
export const listUserStoreItemBidsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const rawQuery = { ...req.query, query: `bidderId==${userId}` };
    const parsed = listItemRequestSchema.parse({ query: rawQuery });
    const result = await listUserStoreItemBids(userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
