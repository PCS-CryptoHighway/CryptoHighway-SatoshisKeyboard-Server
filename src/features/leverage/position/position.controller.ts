import { Decimal } from '@prisma/client/runtime/library';
import { NextFunction, Response } from 'express';
import { createPosition } from './position.service';
import { AuthRequest } from '../../../core/types/request';
import { createPositionRequestSchema } from './position.schema';
import { ErrorCode, HttpError } from '../../../core/types/error';

export const createPositionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { side, marginUsd, symbol, leverage } = createPositionRequestSchema.parse({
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
    };
    const result = await createPosition(command);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};
