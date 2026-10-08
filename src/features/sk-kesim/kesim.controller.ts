/**
 * `/sk/boards*` · `/sk/cutoff*` denetleyicileri (M3 · S3-A). Karar YOK: kural
 * `kesim.rules.ts`, yazma `kesim.service.ts`; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { benimBoardlarim, board, kesimGecmisi, kesimKaydi, sonrakiKesim } from './kesim.service';

export const boardSchema = z.object({
  query: z.object({
    lane: z.string().min(1).optional(),
    window: z.string().min(1).optional(),
  }),
});

export const gecmisSchema = z.object({
  query: z.object({
    cursor: z.string().regex(/^\d+$/, 'cursor must be epoch ms').optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

/** Oyuncunun seçili dili (`Accept-Language` → `req.locale`; KARAR 52 b) — `summary` bu dilde. */
const dilOf = (req: AuthRequest): 'en' | 'tr' => (req.locale === 'tr' ? 'tr' : 'en');

const tek = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

export async function boardHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await board(uidOf(req), tek(req.query.lane), tek(req.query.window)));
  } catch (error) {
    next(error);
  }
}

export async function benimBoardlarimHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await benimBoardlarim(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function sonrakiKesimHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await sonrakiKesim(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function kesimGecmisiHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    res.json(await kesimGecmisi(uidOf(req), dilOf(req), tek(req.query.cursor), limit));
  } catch (error) {
    next(error);
  }
}

export async function kesimKaydiHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await kesimKaydi(uidOf(req), req.params.windowStart, dilOf(req)));
  } catch (error) {
    next(error);
  }
}
