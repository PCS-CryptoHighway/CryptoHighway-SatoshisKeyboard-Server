import { NextFunction } from 'express';
import {
  CreateItemCommand,
  CreateItemRequest,
  DeleteItemRequest,
  GetItemRequest,
  UpdateItemCommand,
  UpdateItemRequest,
} from './item.types';
import { Request, Response } from 'express';
import { createItem, deleteItem, getItem, listItem, updateItem } from './item.service';
import { ListItemRequest } from '../../core/types/schema';

// TODO: Testleri yazılacak

export const createItemHandler = async (req: Request, res: Response, next: NextFunction) => {
  const { body } = req as unknown as CreateItemRequest;

  const command: CreateItemCommand = body;

  try {
    const result = await createItem(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const updateItemHandler = async (req: Request, res: Response, next: NextFunction) => {
  const { body, params } = req as unknown as UpdateItemRequest;

  const command: UpdateItemCommand = { ...body, ...params };

  try {
    const result = await updateItem(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const deleteItemHandler = async (req: Request, res: Response, next: NextFunction) => {
  const { params } = req as unknown as DeleteItemRequest;

  try {
    const result = await deleteItem(params.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const getItemHandler = async (req: Request, res: Response, next: NextFunction) => {
  const { params } = req as unknown as GetItemRequest;

  try {
    const result = await getItem(params.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const listItemHandler = async (req: Request, res: Response, next: NextFunction) => {
  const query = req as unknown as ListItemRequest;

  try {
    const result = await listItem(query);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};
