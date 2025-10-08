import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  createStoreItem,
  deleteStoreItem,
  getStoreItem,
  listStoreItem,
  purchaseStoreItem,
  bidStoreItem,
} from './store.item.service';
import { CreateStoreItemCommand } from './store.item.types';
import { HttpError } from '../../../core/types/error';
import { listItemRequestSchema } from '../../../core/types/schema';
export const createStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userItemId, currency, price, quantity, note } = req.body;
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    const command = {
      userItemId,
      currency,
      price,
      quantity,
      note,
      sellerId: user,
    };
    const result = await createStoreItem(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const deleteStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    await deleteStoreItem(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const getStoreItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const result = await getStoreItem(id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listStoreItemsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const result = await listStoreItem(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const purchaseStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    await purchaseStoreItem(id, user);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const bidStoreItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { bid } = req.body;
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    const result = await bidStoreItem({ storeItemId: id, bidderId: user, bid });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};
