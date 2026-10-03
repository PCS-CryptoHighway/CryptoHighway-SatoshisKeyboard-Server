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

/**
 * ⚠️ MÜHÜRLÜ ÜYE — ROTASIZ, VE BİLEREK ÖYLE (2026-08-31).
 *
 * Ölçüm: `user.item.route.ts`te bu handler'a **0 bağlama** var. Rapor 08 §7
 * onu "ölü export" diye işaretlemişti; doğrulandı.
 *
 * 🔴 VE ÖLÜ OLMASI ONU ZARARSIZ YAPMIYOR: `req.params.userItemId` okuyor
 * ama bu router `mergeParams` ile `id` devralıyor ve kendi rotaları
 * `gameSlug`/`itemId`/`slot` tanımlıyor. Yani **bağlandığı gün ilk çağrıda
 * `undefined` ile patlardı** ve sebep burada aranmazdı.
 *
 * 🔓 GERİ AÇILIRSA ÖN KOŞUL: rota `/:userItemId` param'ını AÇIKÇA tanımlar
 * ve `tests/core/route-param-sozlesmesi.test.ts` MUAF listesinden bu kalem
 * DÜŞER. O nöbet muafiyet sayısını cırcırla tutuyor — istisna yalnız
 * küçülebilir.
 *
 * Silinmedi ([[feedback_transform_dont_delete]]): korunan şey render yolu
 * değil, yukarıdaki ÖN KOŞUL.
 */
export async function getUserItemByIdHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { userItemId } = req.params;
    const result = await getUserItemById(undefined, userItemId, req.locale, true);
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
