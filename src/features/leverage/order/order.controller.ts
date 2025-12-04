import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { createOrderRequestSchema, editOrderRequestSchema } from './order.schema';
import { OrderSource } from '@prisma/client';
import { createOrder, getOrders, closeOrder, editOrder } from './order.service';
import { listItemRequestSchema } from '../../../core/types/schema';

export const createOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { symbol, side, type, mode, price, marginUsd, leverage } = createOrderRequestSchema.parse(
      {
        body: req.body,
      },
    ).body;
    const command = {
      symbol,
      side,
      type,
      mode,
      price,
      marginUsd,
      leverage,
      userId,
      source: OrderSource.MARKETPLACE,
    };
    const result = await createOrder(command);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getOrdersHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = listItemRequestSchema.parse({ query: req.query });
    const orders = await getOrders(query, userId);
    res.status(200).json(orders);
  } catch (error) {
    next(error);
  }
};

export const closeOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: orderId } = req.params;
    const result = await closeOrder(orderId, userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const editOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: orderId } = req.params;
    const { takeProfitPrice, stopLossPrice } = req.body;
    const result = await editOrder(orderId, userId, {
      takeProfitPrice,
      stopLossPrice,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
