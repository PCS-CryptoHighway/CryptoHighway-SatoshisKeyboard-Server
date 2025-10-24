import { AuthRequest } from '../../../core/types/request';
import { NextFunction, Response } from 'express';
import { HttpError } from '../../../core/types/error';
import { ErrorCode } from '../../../core/types/error';
import { addFavoriteCoin, getFavoriteCoins, removeFavoriteCoin } from './favorite.service';

export const addFavoriteCoinHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { coin } = req.body;
    const command = {
      coin,
      userId,
    };
    const result = await addFavoriteCoin(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getFavoriteCoinsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const result = await getFavoriteCoins(userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const removeFavoriteCoinHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { coin } = req.params;
    const result = await removeFavoriteCoin(userId, coin);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};
