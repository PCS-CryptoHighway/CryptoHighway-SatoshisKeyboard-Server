import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { createStoreItem } from './store.item.service';
import { CreateStoreItemCommand } from './store.item.types';

export const createStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { itemId, currency, price } = req.body;
    const command: CreateStoreItemCommand = {
      itemId,
      currency,
      price,
      sellerId: req.user?.uid!,
    };
    const result = await createStoreItem(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};
