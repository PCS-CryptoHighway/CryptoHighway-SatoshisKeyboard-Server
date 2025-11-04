import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  createCaravanItem,
  deleteCaravanItem,
  getActiveCaravanItems,
  getAllCaravanItems,
  getCaravanItem,
  updateCaravanItem,
} from './caravan.item.service';
import { listItemRequestSchema } from '../../../core/types/schema';

export async function createCaravanItemHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await createCaravanItem(req.body);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function updateCaravanItemHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await updateCaravanItem({ ...req.body, id: req.params.id });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function getCaravanItemByIdHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = req.params;
    const result = await getCaravanItem(id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function deleteCaravanItemHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = req.params;
    await deleteCaravanItem(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
export async function getActiveCaravanItemsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getActiveCaravanItems(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getAllCaravanItemsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getAllCaravanItems(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
