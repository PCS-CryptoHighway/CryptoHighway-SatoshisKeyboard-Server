import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  listTradePairs,
  getTradePair,
  createTradePair,
  listPairsForItem,
  listTradeableItems,
} from './trade.pair.service';
import { HttpError } from '../../../core/types/error';
import { eskiIstemciMi } from '../eski-istemci';

export const listTradePairsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await listTradePairs(eskiIstemciMi(req));
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getTradePairHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const result = await getTradePair(id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const createTradePairHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { baseItemId, quoteAsset, quoteItemId, minQuantity, pricePrecision } = req.body;
    const result = await createTradePair({
      baseItemId,
      quoteAsset,
      quoteItemId,
      minQuantity,
      pricePrecision,
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listPairsForItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { itemId } = req.params;
    const result = await listPairsForItem(itemId, eskiIstemciMi(req));
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const listTradeableItemsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await listTradeableItems(eskiIstemciMi(req));
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
