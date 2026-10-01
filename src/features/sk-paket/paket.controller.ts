/**
 * `/sk/packs` denetleyicileri (M2 · S2-c). Kural `paket.rules.ts`, yazma
 * `paket.service.ts`; burası yalnız HTTP'ye çevirir. Para birimi istekte ve
 * cevapta küçük harf (`gold` · `h2o`).
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { PAKET_PARALARI } from './paket.rules';
import { acilisDefteri, paketAc, paketGeriSat, paketListesi } from './paket.service';

/** İstemcinin ürettiği açılış kimliği (uuid ya da benzeri): 8–64, URL'de güvenli. */
const ACILIS_KIMLIGI = /^[A-Za-z0-9_-]{8,64}$/;

const kucukHarf = (v: unknown) => (typeof v === 'string' ? v.toLowerCase() : v);

export const paketAcSchema = z.object({
  body: z
    .object({
      openingId: z.string({ required_error: 'openingId is required' }).regex(ACILIS_KIMLIGI, 'openingId must be 8-64 of [A-Za-z0-9_-]'),
      packId: z.preprocess(kucukHarf, z.enum(['scroll', 'cosmetic'], { required_error: 'packId is required' })),
      // S2-k: `keys` döndü; hediye paketinde para verilmeyebilir (gold diye kaydedilir).
      currency: z.preprocess(kucukHarf, z.enum(PAKET_PARALARI)).optional(),
      gift: z.boolean({ invalid_type_error: 'gift must be true or false' }).optional(),
    })
    .superRefine((b, ctx) => {
      if (!b.gift && b.currency === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['currency'], message: 'currency is required' });
    })
    .transform((b) => ({ ...b, currency: b.currency ?? 'gold' })),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

export async function paketListesiHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await paketListesi(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function paketAcHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    // `validator` şemayı sınar ama gövdeyi değiştirmez → küçük harf burada da.
    const { body } = paketAcSchema.parse({ body: req.body });
    const { created, opening, balances } = await paketAc(uidOf(req), body);
    res.status(created ? 201 : 200).json({ opening, balances });
  } catch (error) {
    next(error);
  }
}

export async function paketGeriSatHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.openingId ?? '');
    if (!ACILIS_KIMLIGI.test(id)) throw new HttpError(404, 'Opening not found', undefined, 'OPENING_NOT_FOUND');
    res.json(await paketGeriSat(uidOf(req), id));
  } catch (error) {
    next(error);
  }
}

export async function acilisDefteriHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const cursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : null;
    res.json(await acilisDefteri(uidOf(req), cursor));
  } catch (error) {
    next(error);
  }
}
