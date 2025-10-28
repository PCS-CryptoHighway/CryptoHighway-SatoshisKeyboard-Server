import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { createSignal, getCurrentSignal } from './signal.service';

//TODO: TESTLER YAZILACAK

export const createSignalHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await createSignal(req.body);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getCurrentSignalHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getCurrentSignal();
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
