/**
 * SK Merge Fall denetleyicileri (M4 · S5-b). Kural `replay.rules.ts`, yazma
 * `merge-fall.service.ts`, fiyat `merge-fall.fiyat.ts`; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { redisMergeFallKaynagi } from './merge-fall.fiyat';
import { EN_COK_HAMLE, basla, bitir, kurul, oyunlarim } from './merge-fall.service';

/**
 * Yalnız biçim: sayı mı, tamsayı mı. Kural denetimi (sıra, sütun aralığı,
 * taşmadan sonra hamle) replay'indir — bozuk defter 400 değil oyun VOID olur.
 */
export const mergeFallBitirSchema = z.object({
  body: z.object({
    moves: z
      .array(z.object({ i: z.number().int(), col: z.number() }).strict(), { required_error: 'moves is required' })
      .min(1, 'moves must not be empty')
      .max(EN_COK_HAMLE, `moves must have at most ${EN_COK_HAMLE} entries`),
  }),
});

const kaynak = redisMergeFallKaynagi();

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

export async function mergeFallBaslaHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await basla(uidOf(req), kaynak));
  } catch (error) {
    next(error);
  }
}

export async function mergeFallBitirHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await bitir(uidOf(req), req.params.id, req.body.moves, kaynak));
  } catch (error) {
    next(error);
  }
}

export async function mergeFallOyunlarHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const limit = Number(req.query.limit);
    res.json(await oyunlarim(uidOf(req), Number.isFinite(limit) ? limit : 20));
  } catch (error) {
    next(error);
  }
}

export async function mergeFallKurulHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await kurul(uidOf(req)));
  } catch (error) {
    next(error);
  }
}
