import { AuthRequest } from '../../../core/types/request';
import { NextFunction, Response } from 'express';
import { listItemRequestSchema } from '../../../core/types/schema';
import { HttpError } from '../../../core/types/error';
import {
  listUserStoreBids,
  listUserStoreItems,
  listUserStoreItemBids,
  listUserStorePurchases,
  listUserStoreSales,
  acceptStoreItemBid,
  rejectStoreItemBid,
  pendingStoreItemBid,
  cancelStoreItemBid,
} from './user.store.service';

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

    const parsed = listItemRequestSchema.parse({ query: req.query });

    const result = await listUserStoreSales(userId, parsed);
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
    const parsed = listItemRequestSchema.parse({ query: req.query });
    const result = await listUserStorePurchases(userId, parsed);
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
    const parsed = listItemRequestSchema.parse({ query: req.query });
    const result = await listUserStoreItems(userId, parsed);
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
    const parsed = listItemRequestSchema.parse({ query: req.query });
    const result = await listUserStoreItemBids(userId, parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

// Kullanıcının mağazadaki itemlere yaptığı teklifleri listeler
export const listUserStoreBidsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const parsed = listItemRequestSchema.parse({ query: req.query });
    const result = await listUserStoreBids(userId, parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const acceptStoreItemBidHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { bidId } = req.params;
    const result = await acceptStoreItemBid(bidId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const rejectStoreItemBidHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { bidId } = req.params;
    const result = await rejectStoreItemBid(bidId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const pendingStoreItemBidHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { bidId } = req.params;
    const result = await pendingStoreItemBid(bidId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const cancelStoreItemBidHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { bidId } = req.params;
    const result = await cancelStoreItemBid(bidId, req.user!.uid);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
