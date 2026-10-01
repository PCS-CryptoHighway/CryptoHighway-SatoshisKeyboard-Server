import { AuthRequest } from '../../core/types/request';
import { Response, NextFunction } from 'express';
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
//
// `owned` (PLAY-PARA · 2026-10-01, add-only): oturumdaki oyuncunun bu paketi
// geri alınmamış (COMPLETED) bir satırla taşıyıp taşımadığı — sağlayıcı fark
// etmez; `purchase.service` Google sahiplik kapısıyla AYNI kural. Mağaza
// "Owned" çizgisini UYDURMADAN buradan çizer. Mevcut alanlar değişmez.
export const getPackCatalogHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const packs = await prisma.packDefinition.findMany({
      where: { active: true },
      select: {
        id: true,
        key: true, appleProductId: true, googleProductId: true, name: true, description: true,
        gold: true, itemsJson: true, founderWindowHours: true,
      },
      orderBy: { priceUsd: 'asc' },
    });
    const visible = packs.filter(p => !isPackBlocked(p.key));
    const userId = req.user?.uid;
    const sahipOlunan = new Set<string>();
    if (userId && visible.length > 0) {
      const satirlar = await prisma.purchase.findMany({
        where: {
          userId,
          type: 'PACK',
          status: 'COMPLETED',
          packId: { in: visible.map(p => p.id) },
        },
        select: { packId: true },
      });
      for (const s of satirlar) if (s.packId) sahipOlunan.add(s.packId);
    }
    res.status(200).json({
      data: visible.map(({ id, ...p }) => ({ ...p, owned: sahipOlunan.has(id) })),
    });
  } catch (error) {
    next(error);
  }
};
