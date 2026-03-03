import { NextFunction, Response } from 'express';
import { addOrder, closeAllPositions, closePosition } from './position.service';
import { AuthRequest } from '../../../core/types/request';
import { closeAllPositionsSchema } from './position.schema';
import { listItemRequestSchema } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { getPositions } from './position.service';
import { PositionCloseReason } from '@prisma/client';
import { validate } from '../../../utils/validate';
import { OrderSource } from '@prisma/client';
import { harvestOpenProfits, previewHarvestOpenProfits } from './position.service';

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
    const warning =
      result.source === OrderSource.SIGNAL
        ? 'Sinyallerin dışında hareket ediyorsunuz. Bu oyun deneyimi size aittir.'
        : undefined;
    res.status(200).json({ data: result, ...(warning ? { warning } : {}) });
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

export const closeAllPositionsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = validate(closeAllPositionsSchema, req.query);
    await closeAllPositions(userId, query.side, OrderSource.MARKETPLACE);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const harvestProfitsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    await harvestOpenProfits(userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const harvestPreviewHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const uid = req.user?.uid;
    if (!uid) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const result = await previewHarvestOpenProfits(uid);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
