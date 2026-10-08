/**
 * `/sk/streak` · `/sk/trial` · `/sk/path` denetleyicileri (M2 · S2-d).
 * Kural `*.rules.ts`, yazma `*.service.ts`te; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { denemeReplay } from './deneme.service';
import { dilOf, SERI_HATA_TR } from './ilerleme.metin.tr';
import { seriDurumu, seriTalep } from './seri.service';
import { yolDurumu } from './yol.service';

export const seriTalepSchema = z.object({
  body: z.object({
    claimDay: z.string({ required_error: 'claimDay is required' }).regex(/^\d{4}-\d{2}-\d{2}$/, 'claimDay is YYYY-MM-DD (UTC)'),
  }),
});

export function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

export async function seriDurumuHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await seriDurumu(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function seriTalepHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await seriTalep(uidOf(req), req.body.claimDay as string));
  } catch (error) {
    next(dilOf(req.locale) === 'tr' ? seriHatasiTr(error) : error);
  }
}

/** Claim 409'unun TR cümlesi (`code` aynen); tabloda olmayan hata dokunulmadan geçer. */
function seriHatasiTr(error: unknown): unknown {
  if (!(error instanceof HttpError) || error.statusCode !== 409 || !error.code) return error;
  const tr = SERI_HATA_TR[error.code];
  return tr ? new HttpError(409, tr, error.details, error.code) : error;
}

export const replaySchema = z.object({
  body: z.object({ tier: z.string({ required_error: 'tier is required' }) }),
});

export async function replayHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await denemeReplay(uidOf(req), req.body.tier as string));
  } catch (error) {
    next(error);
  }
}

export async function yolHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await yolDurumu(uidOf(req), new Date(), dilOf(req.locale)));
  } catch (error) {
    next(error);
  }
}
