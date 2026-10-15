import { AuthRequest } from '../../core/types/request';
import { Response, NextFunction } from 'express';
import { getAllPurchases, purchase } from './purchase.service';
import prisma from '../../core/config/db';
import { isPackBlocked } from './storefront-guard';
import { HttpError } from '../../core/types/error';
import { listItemRequestSchema } from '../../core/types/schema';
import { esyaAdlari, paketKodlari, paketSatirlarinaAd } from '../items/esya-adi';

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
// "Owned" çizgisini UYDURMADAN buradan çizer. Mevcut alanlar ve aşağıdaki
// `select` DEĞİŞMEZ (RN mağaza aynası `select` bloğunu okur — A-16
// `sunucu-aynasi/uret.mjs`); sahiplik ayrı sorguda, paket `key`iyle eşlenir.
//
// `itemsJson[i].name` (KARAR 105 c · Blok 290, add-only): satırdaki eşyanın
// katalog adı (DB `Item.name`); katalogda yoksa `null`. İstemci adı koddan
// ÜRETMEZ (`name ?? itemCode`). Eski alanlar (`itemCode`, `quantity`, `level`)
// aynen; ad ayrı sorguda (`items/esya-adi.ts`), `select` yine değişmez.
export const getPackCatalogHandler = async (
  req: AuthRequest,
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
    const userId = req.user?.uid;
    const sahipOlunan = new Set<string>();
    if (userId && visible.length > 0) {
      const satirlar = await prisma.purchase.findMany({
        where: {
          userId,
          type: 'PACK',
          status: 'COMPLETED',
          pack: { key: { in: visible.map(p => p.key) } },
        },
        select: { pack: { select: { key: true } } },
      });
      for (const s of satirlar) if (s.pack) sahipOlunan.add(s.pack.key);
    }
    const adlar = await esyaAdlari(visible.flatMap(p => paketKodlari(p.itemsJson)));
    res.status(200).json({
      data: visible.map(p => ({ ...p, owned: sahipOlunan.has(p.key), itemsJson: paketSatirlarinaAd(p.itemsJson, adlar) })),
    });
  } catch (error) {
    next(error);
  }
};
