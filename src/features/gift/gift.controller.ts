/**
 * HEDİYE UÇLARI — M3 (2026-08-27)
 *
 * ⚠ `fromUserId` GÖVDEDEN OKUNMAZ, TOKEN'DAN GELİR.
 * İstemcinin gönderdiği bir kimlik bir İDDİADIR. Gövdeden okunsaydı herkes
 * herkesin envanterini boşaltabilirdi — ve kapıların hiçbiri bunu yakalamazdı,
 * çünkü hepsi "gönderen" olarak o iddiayı doğru sayardı.
 */
import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { sendGift } from './gift.service';

export const sendGiftHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const fromUserId = req.user?.uid;
    if (!fromUserId) throw new HttpError(401, 'Unauthorized');

    // ⚠ Şekil DENETLENİR, cast EDİLMEZ ([[feedback_cast_iddiadir]]): `as` bir
    // iddiadır ve dış girdide denetlemez, SUSTURUR. Canlı 500 üretmişti.
    const govde = req.body as { toUserId?: unknown; userItemId?: unknown; quantity?: unknown };
    const toUserId = typeof govde?.toUserId === 'string' ? govde.toUserId : '';
    const userItemId = typeof govde?.userItemId === 'string' ? govde.userItemId : '';
    const quantity = typeof govde?.quantity === 'number' ? govde.quantity : 1;

    if (!toUserId) throw new HttpError(400, 'toUserId is required', undefined, 'GIFT_NO_TARGET');
    if (!userItemId) {
      throw new HttpError(400, 'userItemId is required', undefined, 'GIFT_NO_ITEM');
    }

    const result = await sendGift({ fromUserId, toUserId, userItemId, quantity });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};
