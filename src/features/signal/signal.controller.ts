import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import {
  applySignal,
  createSignal,
  getCurrentSignal,
  getSignalCards,
  getSignalHistory,
  updateCurrentSignal,
} from './signal.service';
import { HttpError } from '../../core/types/error';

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

export const updateCurrentSignalHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await updateCurrentSignal(req.body);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getSignalHistoryHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) throw new HttpError(401, 'Unauthorized');
    const result = await getSignalHistory(req.user.uid, req.query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getSignalCardsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) throw new HttpError(401, 'Unauthorized');
    const result = await getSignalCards(req.user.uid, req.query);
    res.status(200).json(result);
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

