import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { createCaravanItem } from './caravan.rotation.service';

export async function createCaravanItemHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await createCaravanItem(req.body);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}
