import { NextFunction, Request, Response } from 'express';
import {
  createTopUp,
  updateTopUp,
  deleteTopUp,
  getTopUp,
  listTopUp,
} from './caravan.topup.service';
import { listItemRequestSchema } from '../../../core/types/schema';

export async function createTopUpHandler(req: Request, res: Response, next: NextFunction) {
  const { storeProductId, toAmount, toCurrency } = req.body;
  try {
    const result = await createTopUp({ toAmount, toCurrency, storeProductId });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

/** TopUp günceller. */
export async function updateTopUpHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  const { storeProductId, toAmount, toCurrency } = req.body;
  try {
    const result = await updateTopUp({ id, storeProductId, toAmount, toCurrency });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** TopUp siler. */
export async function deleteTopUpHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  try {
    await deleteTopUp(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Tekil TopUp getirir. */
export async function getTopUpHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  try {
    const result = await getTopUp(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** TopUp listesini döner. */
export const listTopUpHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listTopUp(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
