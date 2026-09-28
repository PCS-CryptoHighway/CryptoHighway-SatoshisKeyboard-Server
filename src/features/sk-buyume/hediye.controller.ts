/**
 * `/sk/gift*` denetleyicileri (M3-E). Kural `hediye.rules.ts`, yazma
 * `hediye.service.ts`; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { hediyeAl, hediyeGonder, hediyeler } from './hediye.service';

export const hediyeGonderSchema = z.object({
  body: z.object({
    toUserId: z.string({ required_error: 'toUserId is required' }).min(1, 'toUserId is required'),
    itemCode: z.string({ required_error: 'itemCode is required' }).min(1, 'itemCode is required'),
    qty: z.number({ required_error: 'qty is required', invalid_type_error: 'qty must be a number' }).int('qty must be a whole number').positive('qty must be positive'),
    level: z.number({ invalid_type_error: 'level must be a number' }).int().min(0).optional(),
  }),
});

export const hediyeAlSchema = z.object({
  body: z.object({
    code: z.string({ required_error: 'code is required', invalid_type_error: 'code must be a string' }).min(1, 'code is required'),
  }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

export async function hediyeGonderHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await hediyeGonder(uidOf(req), req.body));
  } catch (error) {
    next(error);
  }
}

export async function hediyeAlHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await hediyeAl(uidOf(req), req.body.code));
  } catch (error) {
    next(error);
  }
}

export async function hediyelerHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await hediyeler(uidOf(req)));
  } catch (error) {
    next(error);
  }
}
