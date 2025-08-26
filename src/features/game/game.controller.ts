import { NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { Response } from 'express';
import { CreateGameCommand, UpdateGameCommand } from './game.types';
import {
  createGame,
  deleteGame,
  getGame,
  getGameItems,
  listGame,
  updateGame,
} from './game.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { Game } from '@prisma/client';
import { gameIncludeFetchers, GameIncludeMap } from './game.fetchers';

const builder = new ResponseModelBuilder<Game, GameIncludeMap>(gameIncludeFetchers);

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
  const query = requestSchema.parse({ query: req.query });

  try {
    const result = await getGame(id);
    const model = await builder.toModel(result, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

/** Oyun listesini sayfalı veya basit liste olarak döner. */
export const listGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const pageResult = await listGame(query);
    const model = await builder.toCollectionModel(pageResult, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

/** Oyuna bağlı item'ları döner. */
export const getGameItemsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  try {
    const items = await getGameItems(id);
    res.status(200).json(items);
  } catch (error) {
    next(error);
  }
};
