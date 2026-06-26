import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  createOrRefreshDeviceToken,
  getActiveDeviceTokensByUserId,
  revokeDeviceToken,
} from './device.service';
import { ErrorCode, HttpError } from '../../../core/types/error';

//TODO: Testler yazılacak

export const createDeviceTokenHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createOrRefreshDeviceToken({ ...req.body, userId: req.user?.uid });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getActiveDeviceTokensHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const result = await getActiveDeviceTokensByUserId(userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const revokeDeviceTokenHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id: tokenId } = req.params;
    const userId = req.user?.uid;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const result = await revokeDeviceToken(tokenId, userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
