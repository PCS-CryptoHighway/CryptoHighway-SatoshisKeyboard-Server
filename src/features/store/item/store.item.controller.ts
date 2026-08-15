import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import prisma from '../../../core/config/db';
import {
  createStoreItem,
  deleteStoreItem,
  getStoreItem,
  listStoreItem,
  purchaseStoreItem,
  bidStoreItem,
  marketBuyItem,
} from './store.item.service';
import { CreateStoreItemCommand } from './store.item.types';
import { HttpError } from '../../../core/types/error';
import { listItemRequestSchema } from '../../../core/types/schema';
import { listStoreItemsRequestSchema } from './store.item.schema';
export const createStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userItemId, currency, price, quantity, note } = req.body;
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    const command = {
      userItemId,
      currency,
      price,
      quantity,
      note,
      sellerId: user,
    };
    const result = await createStoreItem(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const deleteStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    await deleteStoreItem(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const getStoreItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    // S-06 — resolveLocale (Y-09) req.locale'i sağlar; ilan içeriği TR giydirilir.
    const result = await getStoreItem(id, req.locale);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listStoreItemsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const query = listStoreItemsRequestSchema.parse({ query: req.query });
  try {
    const result = await listStoreItem(query, req.locale);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const purchaseStoreItemHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    await purchaseStoreItem(id, user);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const marketBuyHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    const { itemCode, level, referenceStoreItemId, quantity } = req.body as {
      itemCode?: string;
      level?: number;
      referenceStoreItemId?: string;
      quantity: number;
    };

    let resolvedItemCode = itemCode;
    let resolvedLevel = level ?? 0;

    // Reference path: per-order tap UX — server itemCode+level'i resolve eder.
    if (referenceStoreItemId) {
      const ref = await prisma.storeItem.findUnique({
        where: { id: referenceStoreItemId },
        select: {
          item: { select: { itemCode: true } },
          userItem: { select: { level: true } },
        },
      });
      if (!ref?.item) throw new HttpError(404, 'Reference order not found');
      resolvedItemCode = ref.item.itemCode;
      resolvedLevel = ref.userItem?.level ?? 0;
    }

    if (!resolvedItemCode) {
      throw new HttpError(400, 'itemCode or referenceStoreItemId is required');
    }

    const result = await marketBuyItem(user, resolvedItemCode, resolvedLevel, quantity);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const bidStoreItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { bid } = req.body;
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');
    const result = await bidStoreItem({ storeItemId: id, bidderId: user, bid });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};
