import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { createOrderRequestSchema } from './deployment.schema';
import { DeploymentSource } from '@prisma/client';
import { createOrder, getOrders, closeOrder, editOrder } from './deployment.service';
import { listItemRequestSchema } from '../../../core/types/schema';

const INTERNAL_FIELDS = [
  'powerMultiplier',
  'deploymentIndex',
  'failureThreshold',
  'closePrice',
  'filledPrice',
  'price',
] as const;

const sanitizeDeployment = <T extends Record<string, unknown>>(order: T) => {
  const result = { ...order };
  for (const field of INTERNAL_FIELDS) {
    delete result[field];
  }
  return result;
};

const sanitizeDeployments = <T extends Record<string, unknown>>(orders: T[]) =>
  orders.map(sanitizeDeployment);

export const createOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { symbol, side, type, mode, price, baseEnergy } = createOrderRequestSchema.parse(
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
      baseEnergy,
      userId,
      source: DeploymentSource.MARKETPLACE,
    };
    const result = await createOrder(command);
    res.status(201).json({ data: sanitizeDeployment(result) });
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
    res.status(200).json({
      ...orders,
      data: sanitizeDeployments(orders.data),
    });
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
    const result = await editOrder(orderId, userId, {
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
