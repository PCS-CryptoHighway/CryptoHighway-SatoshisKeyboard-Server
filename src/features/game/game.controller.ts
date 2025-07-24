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
import { ResponseModelBuilder } from '../../core/rest/response';
import { Game } from '@prisma/client';
import { gameIncludeFetchers, GameIncludeMap } from './game.fetchers';

// TODO: Testleri yazılacak

const builder = new ResponseModelBuilder<Game, GameIncludeMap>(gameIncludeFetchers);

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

export const deleteGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;
  try {
    await deleteGame(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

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

export const listGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const pageResult = await listGame(query);
    const model = await builder.toPageModel(
      pageResult.data,
      query,
      pageResult.page,
      pageResult.size,
      pageResult.totalItems,
    );
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

export const getGameItemsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  try {
    const items = await getGameItems(id);
    res.status(200).json(items);
  } catch (error) {
    next(error);
  }
};
