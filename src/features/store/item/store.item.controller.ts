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
import { ResponseModelBuilder } from '../../../core/rest/responseModel';
import { listItemRequestSchema } from '../../../core/types/schema';
import { StoreItem } from '@prisma/client';
import { StoreItemBidView } from '../../user/bids/bid.types';

const builder = new ResponseModelBuilder<StoreItem>();
const bidBuilder = new ResponseModelBuilder<StoreItemBidView>();

export const createStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userItemId, currency, price } = req.body;
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    const command: CreateStoreItemCommand = {
      userItemId,
      currency,
      price,
      sellerId: user,
    };
    const result = await createStoreItem(command);
    const model = await builder.toModel(result);
    res.status(201).json(model);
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
    const model = await builder.toModel(result);
    res.status(200).json(model);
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
    const model = await builder.toCollectionModel(result, query);
    res.status(200).json(model);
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
    const model = await bidBuilder.toModel(result);
    res.status(201).json(model);
  } catch (error) {
    next(error);
  }
};
