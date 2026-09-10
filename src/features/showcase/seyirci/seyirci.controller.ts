import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { HttpError } from '../../../core/types/error';
import { seyirciVitrini } from './seyirci.service';

/**
 * GET /showcases/:username — bir başkasının vitrini (SEYİRCİ ucu).
 *
 * ⚠ Kimlik ZORUNLUDUR (router `authenticator` arkasında). Kimliksiz bir uç
 *   açılırsa `tests/showcase/public-uc-alan-kisiti.test.ts` (PK-güvenlik-28)
 *   devreye girer ve alan kısıtını {name, imageUrl, level} olarak DAYATIR —
 *   iki nöbet bilerek birbirine kenetlidir.
 * ⚠ Hata `next(error)`e verilir: bu depoda `next` çağrılmayan bir dal, isteği
 *   sonsuza dek ASILI bırakan kayıtlı bir kusurdur (validator düzeltmesi).
 */
export const seyirciVitriniHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const viewerId = req.user?.uid;
    if (!viewerId) throw new HttpError(401, 'Unauthorized');
    const username = String(req.params.username);
    const result = await seyirciVitrini(viewerId, username);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
