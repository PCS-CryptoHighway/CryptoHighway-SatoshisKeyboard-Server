import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  createMarketOrder,
  cancelMarketOrder,
  marketBuy,
  marketSell,
  getMarketQuote,
  getMarketSnapshot,
  listUserOrders,
} from './market.order.service';
import { HttpError } from '../../../core/types/error';
import { listItemRequestSchema } from '../../../core/types/schema';
import { MarketOrderSide } from '@prisma/client';

export const createMarketOrderHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { tradePairId, side, type, price, quantity, expiresAt } = req.body;
    const result = await createMarketOrder({
      userId: user,
      tradePairId,
      side,
      type,
      price,
      quantity,
      expiresAt,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const cancelMarketOrderHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { id } = req.params;
    await cancelMarketOrder({ orderId: id, userId: user });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const marketBuyHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { tradePairId, quantity, maxPrice } = req.body;
    const result = await marketBuy({
      userId: user,
      tradePairId,
      quantity,
      maxPrice,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const marketSellHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { tradePairId, quantity, minPrice } = req.body;
    const result = await marketSell({
      userId: user,
      tradePairId,
      quantity,
      minPrice,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const getMarketQuoteHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { tradePairId, side, quantity } = req.query;
    const result = await getMarketQuote(
      tradePairId as string,
      side as MarketOrderSide,
      Number(quantity),
    );
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getMarketSnapshotHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const result = await getMarketSnapshot(id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listUserOrdersHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUserOrders(query, user);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
