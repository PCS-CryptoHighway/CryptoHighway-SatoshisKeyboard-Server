import { NextFunction, Response } from 'express';
import { listItemRequestSchema } from '../../../core/types/schema';
import {
  getUserGameItems,
  getUserItemById,
  getUserItemByItemId,
  getUserItems,
  getEquippedGameItems,
  equipUserItem,
  unequipUserItem,
} from './user.item.service';
import { AuthRequest } from '../../../core/types/request';
import { getSecureContext } from '../../../core/config/context';

/** Kullanıcının item'larını listeler (paged/list). */
export async function getUserItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const query = listItemRequestSchema.parse({ query: req.query });
    // S-06 — resolveLocale (Y-09) req.locale'i sağlar; içerik TR giydirilir.
    const result = await getUserItems(query, userId, req.locale);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getUserItemByIdHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { userItemId } = req.params;
    const result = await getUserItemById(undefined, userItemId, req.locale);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function getUserItemByItemIdHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { itemId } = req.params;
    const userId = req.user?.uid || getSecureContext()?.userId;
    const level = req.query.level !== undefined ? Number(req.query.level) : 0;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized: userId not found' });
    }

    const result = await getUserItemByItemId(undefined, userId, itemId, level);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function getUserGameItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId, gameSlug } = req.params;
    const result = await getUserGameItems(userId, gameSlug, req.locale);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

// ============== EQUIPMENT HANDLERS ==============

export async function getEquippedGameItemsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id: userId, gameSlug } = req.params;
    const result = await getEquippedGameItems(userId, gameSlug);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function equipUserItemHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const { userItemId, gameSlug, slot } = req.body;
    const result = await equipUserItem(userId, userItemId, gameSlug, Number(slot));
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function unequipUserItemHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId, gameSlug, slot } = req.params;
    const result = await unequipUserItem(userId, gameSlug, Number(slot));
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}
