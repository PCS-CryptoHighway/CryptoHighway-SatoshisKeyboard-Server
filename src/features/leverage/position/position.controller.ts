import { Decimal } from '@prisma/client/runtime/library';
import { NextFunction, Response } from 'express';
import { addOrder, closePosition, createPosition } from './position.service';
import { AuthRequest } from '../../../core/types/request';
import { addOrderRequestSchema, createPositionRequestSchema } from './position.schema';
import { listItemRequestSchema } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { getPositions } from './position.service';
import { PositionCloseReason } from '@prisma/client';

//TODO: TESTLER YAZILACAK

export const createPositionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { side, marginUsd, symbol, leverage, stopLossPrice, takeProfitPrice } =
      createPositionRequestSchema.parse({
        body: req.body,
      }).body;
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const command = {
      symbol,
      side,
      leverage,
      sizeUsd: new Decimal(marginUsd).mul(leverage).toString(),
      marginUsd,
      userId,
      stopLossPrice,
      takeProfitPrice,
    };
    const result = await createPosition(command);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const closePositionHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: positionId } = req.params;
    const result = await closePosition({
      positionId,
      userId,
      closeReason: PositionCloseReason.MANUAL,
    });
    if (!result) {
      throw new HttpError(404, 'Position not found', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const addOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: positionId } = req.params;
    const { stopLossPrice, takeProfitPrice } = addOrderRequestSchema.parse({
      body: req.body,
      params: req.params,
    }).body;
    const command = {
      positionId,
      stopLossPrice,
      takeProfitPrice,
      userId: req.user?.uid,
    };
    const result = await addOrder(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getPositionsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = listItemRequestSchema.parse({ query: req.query });
    const positions = await getPositions(query, userId);
    res.status(200).json(positions);
  } catch (error) {
    next(error);
  }
};
