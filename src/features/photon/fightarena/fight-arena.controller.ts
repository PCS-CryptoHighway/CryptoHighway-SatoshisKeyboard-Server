import { AuthRequest } from '../../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  createFightArena,
  joinFightArena,
  quitFightArena,
  readyToStartParticipant,
  runFightArena,
  completeFightArena,
  listFightArenas,
  getFightArena,
  cancelFightArena,
} from './fight-arena.service';
import { listItemRequestSchema } from '../../../core/types/schema';

export const createFightArenaHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createFightArena({ ...req.body, hostId: req.user?.uid });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const joinFightArenaHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await joinFightArena({
      ...req.body,
      userId: req.user?.uid,
      fightArenaId: req.params.id,
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const quitFightArenaHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await quitFightArena({
      userId: req.user?.uid,
      fightArenaId: req.params.id,
    });
    if (result) res.status(200).json({ data: result });
    else res.status(204).json();
  } catch (error) {
    next(error);
  }
};

export const readyToStartParticipantHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await readyToStartParticipant({
      userId: req.user?.uid,
      fightArenaId: req.params.id,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const runFightArenaHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await runFightArena({ userId: req.user?.uid, fightArenaId: req.params.id });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const completeFightArenaHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await completeFightArena({
      ...req.body,
      fightArenaId: req.params.id,
      hostId: req.user?.uid,
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listFightArenasHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listFightArenas(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getFightArenaHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await getFightArena(req.params.id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const cancelFightArenaHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    await cancelFightArena({ fightArenaId: req.params.id, hostId: req.user?.uid });
    res.status(204).json();
  } catch (error) {
    next(error);
  }
};
