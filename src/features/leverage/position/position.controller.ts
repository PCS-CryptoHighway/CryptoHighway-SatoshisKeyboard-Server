import { NextFunction, Response } from 'express';
import { addOrder, closePosition } from './position.service';
import { AuthRequest } from '../../../core/types/request';
import { addOrderRequestSchema } from './position.schema';
import { listItemRequestSchema } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { getPositions } from './position.service';
import { PositionCloseReason } from '@prisma/client';

//TODO: TESTLER YAZILACAK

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
    const { stopLossPrice, takeProfitPrice } = req.body;
    const result = await addOrder(positionId, userId, {
      stopLossPrice,
      takeProfitPrice,
    });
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
