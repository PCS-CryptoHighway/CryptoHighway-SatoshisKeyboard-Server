import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { applySignal, createSignal, getCurrentSignal, getSignalPositions } from './signal.service';
import { HttpError } from '../../core/types/error';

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

export const applySignalHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.user) throw new HttpError(401, 'Unauthorized');
    const result = await applySignal(req.user.uid);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getSignalPositionsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) throw new HttpError(401, 'Unauthorized');
    const result = await getSignalPositions(req.user.uid);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
