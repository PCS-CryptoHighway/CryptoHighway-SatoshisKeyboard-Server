import { AuthRequest } from '../../core/types/request';
import { Request, Response, NextFunction } from 'express';
import { getAllPurchases, purchase } from './purchase.service';
import prisma from '../../core/config/db';
import { isPackBlocked } from './storefront-guard';
import { HttpError } from '../../core/types/error';
import { listItemRequestSchema } from '../../core/types/schema';

//TODO: production birleşmesinde önce migration test veritabanına uygulanması gerekiyor, store product topup ve caravan-item refactor edildi tablolar tamamen temizlenmeli

export const purchaseHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'unauthorized request');
    const result = await purchase({
      ...req.body,
      userId: userId,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getAllPurchasesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = listItemRequestSchema.parse({ query: req.query });
    const result = await getAllPurchases(parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

// Aktif PackDefinition kataloğu — vitrin kalkanının bloklamadıkları.
export const getPackCatalogHandler = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const packs = await prisma.packDefinition.findMany({
      where: { active: true },
      select: {
        key: true, appleProductId: true, googleProductId: true, name: true, description: true,
        gold: true, itemsJson: true, founderWindowHours: true,
      },
      orderBy: { priceUsd: 'asc' },
    });
    const visible = packs.filter(p => !isPackBlocked(p.key));
    res.status(200).json({ data: visible });
  } catch (error) {
    next(error);
  }
};
