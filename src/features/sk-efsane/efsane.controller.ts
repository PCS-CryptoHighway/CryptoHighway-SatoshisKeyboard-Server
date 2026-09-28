/**
 * `/sk/legend` · `/sk/council` · `/sk/vote` · `/sk/hall` denetleyicileri
 * (M3 · S3-B). Karar YOK: kural `efsane.rules.ts`, yazma `efsane.service.ts`;
 * burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import {
  efsaneyiOku,
  hallOku,
  kalkanIstegi,
  konseyiOku,
  koltugumuOku,
  oySonuclari,
  oyVer,
  oylariOku,
  tahtiAl,
} from './efsane.service';

export const tahtSchema = z.object({
  body: z
    .object({ keyboardId: z.string().min(1).optional() })
    .strict()
    .optional()
    .default({}),
});

export const oySchema = z.object({
  body: z
    .object({
      optionId: z.string().min(1, 'optionId is required'),
      lockKeyUnits: z
        .number({ invalid_type_error: 'lockKeyUnits must be a number' })
        .int('lockKeyUnits must be an integer')
        .min(0, 'lockKeyUnits must be 0 or more')
        .optional()
        .default(0),
    })
    .strict(),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

const sar =
  (f: (req: AuthRequest, res: Response) => Promise<void>) =>
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      await f(req, res);
    } catch (error) {
      next(error);
    }
  };

export const efsaneHandler = sar(async (req, res) => {
  res.json(await efsaneyiOku(uidOf(req)));
});

export const tahtHandler = sar(async (req, res) => {
  res.status(201).json(await tahtiAl(uidOf(req), req.body?.keyboardId));
});

export const kalkanHandler = sar(async (req) => {
  await kalkanIstegi(uidOf(req));
});

export const konseyHandler = sar(async (req, res) => {
  res.json(await konseyiOku(uidOf(req)));
});

export const koltukHandler = sar(async (req, res) => {
  res.json(await koltugumuOku(uidOf(req)));
});

export const oyHandler = sar(async (req, res) => {
  res.json(await oylariOku(uidOf(req)));
});

export const oyVerHandler = sar(async (req, res) => {
  res.status(201).json(await oyVer(uidOf(req), req.body.optionId, req.body.lockKeyUnits ?? 0));
});

export const oySonucHandler = sar(async (req, res) => {
  res.json(await oySonuclari(uidOf(req)));
});

export const hallHandler = sar(async (req, res) => {
  res.json(await hallOku(uidOf(req)));
});
