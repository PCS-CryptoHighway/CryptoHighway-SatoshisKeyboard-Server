import { NextFunction, Response } from 'express';
import { listItemRequestSchema } from '../../../core/types/schema';
import { getUserGameItems, getUserItemById, getUserItems } from './user.item.service';
import { AuthRequest } from '../../../core/types/request';

/** Kullanıcının item'larını listeler (paged/list). */
export async function getUserItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getUserItems(query, userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getUserItemByIdHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { userItemId } = req.params;
    const result = await getUserItemById(undefined, userItemId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function getUserGameItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const { game } = req.query;
    const result = await getUserGameItems(userId, game as string);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}
