import { NextFunction, Response } from 'express';
import { createP2PTrade } from './trade.service';
import { AuthRequest } from '../../../core/types/request';
import { ErrorCode, HttpError } from '../../../core/types/error';

//TODO: Testler Yazılacak

export const createP2PTradeHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const result = await createP2PTrade({
      ...req.body,
      buyerId: userId,
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};
