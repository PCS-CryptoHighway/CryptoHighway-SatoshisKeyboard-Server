/**
 * `/sk` denetleyicileri (M1-B1, 2026-09-21).
 * Karar YOK: kapı ve veri `sk.service.ts`te; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Request, Response } from 'express';

import { AuthRequest } from '../../core/types/request';
import { bootstrap, skAcikMi, skModulAcikMi, sunucuZamani } from './sk.service';

/**
 * Bayrak kapalıysa yüzey YOKTUR: 404. Gerekçe `sk.service.ts` başlığında
 * (403/503 2.0'ın varlığını ilan ederdi).
 */
export async function skKapisi(_req: Request, res: Response, next: NextFunction) {
  try {
    if (!(await skAcikMi())) {
      res.status(404).json({ message: 'Not Found' });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Kimlikli bir SK modülünün kapısı (M1-C · S1). Şemsiye kapısından SONRA
 * ve `authenticator`dan SONRA koşar; modül bayrağı bu kullanıcı için
 * kapalıysa yine **404** — şemsiyeyle aynı gerekçe.
 */
export function skModulKapisi(bayrak: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const uid = req.user?.uid;
      if (!uid || !(await skModulAcikMi(uid, bayrak))) {
        res.status(404).json({ message: 'Not Found' });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function timeHandler(_req: Request, res: Response) {
  res.json(sunucuZamani());
}

export async function bootstrapHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await bootstrap());
  } catch (error) {
    next(error);
  }
}
