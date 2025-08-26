import { NextFunction } from 'express';
import { CreateItemCommand, UpdateItemCommand } from './item.types';
import { Response } from 'express';
import { createItem, deleteItem, getItem, listItem, updateItem } from './item.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { Item } from '@prisma/client';
import { itemIncludeFetchers, ItemIncludeMap } from './item.fetchers';
import { AuthRequest } from '../../core/types/request';

const builder = new ResponseModelBuilder<Item, ItemIncludeMap>(itemIncludeFetchers);

/** Item oluşturur. */
export const createItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const body = req.body;

  const command: CreateItemCommand = { ...body };

  try {
    const result = await createItem(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

/** Item günceller. */
export const updateItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const body = req.body;

  const command: UpdateItemCommand = { ...body, id };

  try {
    const result = await updateItem(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/** Item siler. */
export const deleteItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  try {
    await deleteItem(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

/** Tekil item getirir. Includes destekler. */
export const getItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  const query = requestSchema.parse({ query: req.query });

  try {
    const result = await getItem(id);
    const model = await builder.toModel(result, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

/** Item listesini sayfalı veya basit liste olarak döner. */
export const listItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const result = await listItem(query);
    const model = await builder.toCollectionModel(result, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};
