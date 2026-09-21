/**
 * `/sk` denetleyicileri (M1-B1, 2026-09-21).
 * Karar YOK: kapı ve veri `sk.service.ts`te; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Request, Response } from 'express';

import { bootstrap, skAcikMi, sunucuZamani } from './sk.service';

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
