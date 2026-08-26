/**
 * TAKAS UÇLARI — M3 (2026-08-27)
 *
 * ⚠ Kimlik TOKEN'DAN gelir, gövdeden DEĞİL. Gövdeden okunsaydı herkes
 * başkasının adına masa kurar, kalem koyar ve kilitlerdi — ve servisin
 * taraf denetimi o sahte kimliği doğru sayardı.
 */
import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  createBarter,
  setBarterItems,
  lockBarter,
  cancelBarter,
  listBarters,
  type BarterKalem,
} from './barter.service';

function kimlik(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

/**
 * Gövdedeki kalem listesini ŞEKİL DENETİMİYLE okur — cast etmez.
 *
 * ⚠ `as BarterKalem[]` yazılsaydı `quantity: "5"` (dize) sessizce geçerdi ve
 * hata ancak veritabanı katmanında, anlaşılmaz bir biçimde çıkardı
 * ([[feedback_cast_iddiadir]]: `as` denetlemez, SUSTURUR).
 */
function kalemleriOku(ham: unknown): BarterKalem[] {
  if (!Array.isArray(ham)) {
    throw new HttpError(400, 'items must be an array', undefined, 'BARTER_BAD_ITEMS');
  }
  return ham.map(k => {
    const o = k as { userItemId?: unknown; quantity?: unknown };
    const userItemId = typeof o?.userItemId === 'string' ? o.userItemId : '';
    const quantity = typeof o?.quantity === 'number' ? o.quantity : NaN;
    if (!userItemId || !Number.isFinite(quantity)) {
      throw new HttpError(400, 'Invalid item entry', undefined, 'BARTER_BAD_ITEMS');
    }
    return { userItemId, quantity };
  });
}

export const createBarterHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const fromUserId = kimlik(req);
    const govde = req.body as { toUserId?: unknown };
    const toUserId = typeof govde?.toUserId === 'string' ? govde.toUserId : '';
    if (!toUserId) throw new HttpError(400, 'toUserId is required', undefined, 'BARTER_NO_TARGET');
    const result = await createBarter({ fromUserId, toUserId });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const setBarterItemsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = kimlik(req);
    const { id } = req.params;
    const items = kalemleriOku((req.body as { items?: unknown })?.items);
    const result = await setBarterItems({ barterId: id, userId, items });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const lockBarterHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = kimlik(req);
    const { id } = req.params;
    const result = await lockBarter({ barterId: id, userId });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const cancelBarterHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = kimlik(req);
    const { id } = req.params;
    const result = await cancelBarter({ barterId: id, userId });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listBartersHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = kimlik(req);
    res.status(200).json({ data: await listBarters(userId) });
  } catch (error) {
    next(error);
  }
};
