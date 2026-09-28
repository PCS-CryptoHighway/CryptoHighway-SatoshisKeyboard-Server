import { NextFunction, Response } from 'express';
import z from 'zod';
import { AuthRequest } from '../../../core/types/request';
import { HttpError } from '../../../core/types/error';
import { RESMI_AZAMI_ADET } from './caravan-official.katalog';
import { resmiAlim, resmiVitrin } from './caravan-official.service';

const alimGovdesi = z
  .object({
    itemCode: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(RESMI_AZAMI_ADET).default(1),
    clientKey: z.string().min(8).max(64),
  })
  .strict();

export async function resmiVitrinHandler(_req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.status(200).json({ data: await resmiVitrin() });
  } catch (error) {
    next(error);
  }
}

export async function resmiAlimHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const kullanici = req.user;
    if (!kullanici) throw new HttpError(401, 'Unauthorized');
    const govde = alimGovdesi.safeParse(req.body ?? {});
    if (!govde.success) {
      throw new HttpError(400, 'Invalid purchase request', govde.error.flatten(), 'INVALID_REQUEST');
    }
    res.status(200).json({ data: await resmiAlim(kullanici.uid, govde.data) });
  } catch (error) {
    next(error);
  }
}
