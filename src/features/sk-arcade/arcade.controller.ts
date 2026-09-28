/**
 * Arcade denetleyicileri (M1-C · C5d → M3 · S4-A). Kural
 * `arcade-tur.rules.ts`, yazma `arcade.service.ts`, fiyat `arcade.fiyat.ts`
 * (strike ile AYNI okuyucu, piyasa başına anahtar); burası yalnız HTTP'ye
 * çevirir.
 *
 * Süreç içi zamanlayıcı YOK (S4-A): kilit/kapanış `workers/sk-arcade.worker.ts`
 * 1 sn döngüsünde işlenir; her okuma yine tembel işler (worker ölüyse tur
 * yine `lockAt`/`closeAt` ANININ fiyatıyla kapanır).
 *
 * Aynı handler'lar iki yoldan bağlanır: `/sk/arcade/*` (M3) ve takma ad
 * `/sk/onboarding/arcade/*` (uyanış beat'i; S6 "eski ad yeniye yönlendirilir").
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { ARCADE_MIKTARLAR, ARCADE_TARAFLARI } from './arcade-tur.rules';
import { redisArcadeKaynagi } from './arcade.fiyat';
import { board, girisDurumu, girislerim, girisYap, havuzlariOku, sonuclar, turuOku } from './arcade.service';

const stakeSemasi = z
  .number({ required_error: 'stake is required', invalid_type_error: 'stake must be a number' })
  .refine((s) => ARCADE_MIKTARLAR.includes(s), { message: `stake must be one of ${ARCADE_MIKTARLAR.join(', ')}` });
const sideSemasi = z.enum(ARCADE_TARAFLARI, {
  required_error: 'side is required',
  invalid_type_error: 'side must be up or down',
});

/** Takma ad (`/sk/onboarding/arcade/entry`): `roundId` zorunlu — uyanış beat'inin sözleşmesi. */
export const arcadeGirisSchema = z.object({
  body: z.object({
    roundId: z.string().min(1, 'roundId is required'),
    side: sideSemasi,
    stake: stakeSemasi,
  }),
});

/** M3 (`/sk/arcade/entry`): `roundId` (görülen tur) ya da `poolId` (havuzun çağrılan turu); en az biri. */
export const arcadeHavuzGirisSchema = z.object({
  body: z
    .object({
      roundId: z.string().min(1).optional(),
      poolId: z.string().min(1).optional(),
      side: sideSemasi,
      stake: stakeSemasi,
    })
    .refine((b) => Boolean(b.roundId || b.poolId), { message: 'roundId or poolId is required' }),
});

const kaynak = redisArcadeKaynagi();

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

const tekParametre = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined);
const sayiParametre = (v: unknown): number | undefined => {
  const n = Number(tekParametre(v));
  return Number.isFinite(n) ? n : undefined;
};

export async function arcadeHavuzlarHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await havuzlariOku(uidOf(req), kaynak));
  } catch (error) {
    next(error);
  }
}

export async function arcadeTurHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await turuOku(uidOf(req), kaynak, new Date(), tekParametre(req.query.pool)));
  } catch (error) {
    next(error);
  }
}

export async function arcadeGirisHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const g = await girisYap(uidOf(req), { roundId: req.body.roundId, poolId: req.body.poolId }, req.body.side, req.body.stake, kaynak);
    res.status(201).json(g);
  } catch (error) {
    next(error);
  }
}

export async function arcadeDurumHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await girisDurumu(uidOf(req), req.params.id, kaynak));
  } catch (error) {
    next(error);
  }
}

export async function arcadeGirislerimHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await girislerim(uidOf(req), kaynak, { cursor: tekParametre(req.query.cursor), limit: sayiParametre(req.query.limit) }));
  } catch (error) {
    next(error);
  }
}

export async function arcadeSonuclarHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const pool = tekParametre(req.query.pool);
    if (!pool) throw new HttpError(400, 'pool is required');
    res.json(await sonuclar(uidOf(req), kaynak, pool, sayiParametre(req.query.limit)));
  } catch (error) {
    next(error);
  }
}

export async function arcadeBoardHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const window = tekParametre(req.query.window) ?? 'today';
    if (window !== 'today') throw new HttpError(400, 'window must be today');
    res.json(await board(uidOf(req), kaynak));
  } catch (error) {
    next(error);
  }
}
