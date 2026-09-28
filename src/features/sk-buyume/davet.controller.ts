/**
 * `/sk/invite` denetleyicileri (M3-E). Kural `davet.rules.ts`, yazma
 * `davet.service.ts`; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { davetDurumu, davetKabul } from './davet.service';

export const davetKabulSchema = z.object({
  body: z.object({
    code: z.string({ required_error: 'code is required', invalid_type_error: 'code must be a string' }).min(1, 'code is required'),
  }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

export async function davetDurumuHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await davetDurumu(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function davetKabulHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await davetKabul(uidOf(req), req.body.code));
  } catch (error) {
    next(error);
  }
}
