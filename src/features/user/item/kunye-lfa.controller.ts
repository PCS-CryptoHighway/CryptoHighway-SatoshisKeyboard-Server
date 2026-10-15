/**
 * LFA KÜNYESİ — UÇ NOKTA (KARAR 106 S3 · Blok 313).
 *
 * Yetki: rota `/users/:id/items` altına asılıdır; `requirePermission` +
 * `requireSelfOrAdmin` PARENT rotada (user.route.ts) — burada ikinci kapı
 * yazılmaz (envanter haritası emsali).
 */

import { NextFunction, Response } from 'express';

import { AuthRequest } from '../../../core/types/request';
import { lfaKunyeSatirlari } from '../../items/kunye/kunye.lfa';

/** `GET /users/:id/items/kunye/lfa` */
export async function getLfaKunyeHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const data = await lfaKunyeSatirlari(userId, req.locale);
    res.status(200).json({ data });
  } catch (error) {
    next(error);
  }
}
