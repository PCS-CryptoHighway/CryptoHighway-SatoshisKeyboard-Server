import { NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { Response } from 'express';
import { CreateGameCommand, UpdateGameCommand } from './game.types';
import { createGame, deleteGame, getGame, listGame, updateGame } from './game.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';

/** Oyun oluşturur. */
export const createGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const body = req.body;
  const command: CreateGameCommand = { ...body };
  try {
    const result = await createGame(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

/** Oyun günceller. */
export const updateGameHander = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const body = req.body;
  const command: UpdateGameCommand = { ...body, id };
  try {
    const result = await updateGame(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/** Oyun siler. */
export const deleteGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;
  try {
    await deleteGame(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

/** Tekil oyun getirir. Includes destekler. */
export const getGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;
  try {
    const result = await getGame(id, req.locale); // Blok 326 — Accept-Language
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/** Oyun listesini sayfalı veya basit liste olarak döner. */
export const listGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const result = await listGame(query, req.locale); // Blok 326 — Accept-Language
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
