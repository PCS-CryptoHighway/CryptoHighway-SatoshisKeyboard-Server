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
  const result = { ...order } as Record<string, unknown>;
  for (const field of INTERNAL_FIELDS) {
    delete result[field];
  }
  // Plan §57 — Apple-safe terminology remap (Plan §16.5 + §23.2). DB
  // DeploymentSide enum (ATTACK/REINFORCE) korunur (migration scope büyük);
  // API response boundary'sinde standart trading dil'ine (LONG/SHORT)
  // translate edilir. Cryptomania/Lebit precedent — Apple 3.1.5(a) safe.
  if (result.side === 'ATTACK') result.side = 'LONG';
  else if (result.side === 'REINFORCE') result.side = 'SHORT';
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
    res.status(200).json({ data: sanitizeDeployment(result) });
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
    res.status(200).json({ data: sanitizeDeployment(result) });
  } catch (error) {
    next(error);
  }
};
