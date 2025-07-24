import { NextFunction } from 'express';
import { CreateItemCommand, UpdateItemCommand } from './item.types';
import { Response } from 'express';
import { createItem, deleteItem, getItem, listItem, updateItem } from './item.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';
import { ResponseModelBuilder } from '../../core/rest/response';
import { Item } from '@prisma/client';
import { itemIncludeFetchers, ItemIncludeMap } from './item.fetchers';
import { AuthRequest } from '../../core/types/request';

const builder = new ResponseModelBuilder<Item, ItemIncludeMap>(itemIncludeFetchers);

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

export const deleteItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  try {
    await deleteItem(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const getItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  console.log(id);

  const query = requestSchema.parse({ query: req.query });

  console.log(query);

  try {
    const result = await getItem(id);
    console.log('Result -> ', result);
    const model = await builder.toModel(result, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

export const listItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const pageResult = await listItem(query);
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
