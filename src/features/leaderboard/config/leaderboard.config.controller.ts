import { NextFunction, Response } from 'express';
import {
  createLeaderboardConfig,
  deleteLeaderboardConfig,
  findAll,
  findByName,
  updateLeaderboardConfig,
} from './leaderboard.config.service';
import { AuthRequest } from '../../../core/types/request';

//TODO: TESTLER  YAZILACAK

export const createLeaderboardConfigHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { name, strategy, rewardToken, sourceType, gameId, positionMode } = req.body;
    const command = { name, strategy, rewardToken, sourceType, gameId, positionMode };
    const result = await createLeaderboardConfig(command);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const updateLeaderboardConfigHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { strategy, rewardToken, sourceType, gameId, positionMode } = req.body;
    const { name } = req.params;
    const command = { name, strategy, rewardToken, sourceType, gameId, positionMode };
    const result = await updateLeaderboardConfig(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const deleteLeaderboardConfigHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { name } = req.params;
    await deleteLeaderboardConfig(name);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const findByNameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name } = req.params;
    const result = await findByName(name);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const findAllHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await findAll();
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
