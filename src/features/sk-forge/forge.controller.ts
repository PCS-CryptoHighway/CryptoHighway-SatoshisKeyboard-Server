/**
 * `/sk/forge` denetleyicileri (M2 · S2-b). Kural `engel.rules.ts` +
 * `sk-klavye/forge.rules.ts`, yazma `forge.service.ts`; burası yalnız HTTP'ye
 * çevirir. Sözleşme: `M2-MIMARI-NOTU.md` §4.2 + `Server-m2-forge/DURUM.md`
 * › S2-b sözleşme tablosu (iOS `SKOrsServisi` DTO'larıyla alan alan).
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { ISTEMCI_TOHUMU_DESENI } from '../sk-zar/zar.service';
import { DEFTER_TAVAN, STRIKE_ID_DESENI, defter, esyalar, istemciTohumu, kit, onizleme, tohumlar, vur } from './forge.service';

const bayrak = z
  .union([z.boolean(), z.enum(['1', '0', 'true', 'false'])])
  .transform((v) => v === true || v === '1' || v === 'true');

export const forgeVurusSchema = z.object({
  body: z.object({
    strikeId: z.string({ required_error: 'strikeId is required' }).regex(STRIKE_ID_DESENI, 'strikeId must be 8 to 64 letters, digits, - or _'),
    keyboardId: z.string({ required_error: 'keyboardId is required' }).min(1).max(64),
    boost: z.boolean({ required_error: 'boost is required', invalid_type_error: 'boost must be true or false' }),
    copy: z.boolean({ required_error: 'copy is required', invalid_type_error: 'copy must be true or false' }),
  }),
});

export const forgeOnizlemeSchema = z.object({
  params: z.object({ keyboardId: z.string().min(1).max(64) }),
  query: z.object({ boost: bayrak.optional(), copy: bayrak.optional() }).passthrough(),
});

export const forgeDefterSchema = z.object({
  query: z
    .object({
      cursor: z.string().regex(STRIKE_ID_DESENI).optional(),
      limit: z.coerce.number().int().min(1).max(DEFTER_TAVAN).optional(),
    })
    .passthrough(),
});

export const forgeIstemciTohumuSchema = z.object({
  body: z.object({
    clientSeed: z
      .string({ required_error: 'clientSeed is required' })
      .transform((s) => s.trim().toLowerCase())
      .pipe(z.string().regex(ISTEMCI_TOHUMU_DESENI, 'clientSeed must be 8 to 64 hex characters')),
  }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

const sorgu = (v: unknown, varsayilan: boolean) => (v === undefined ? varsayilan : v === true || v === '1' || v === 'true');

export async function forgeEsyalarHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await esyalar(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function forgeOnizlemeHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    // Malzeme yalnız Copy Scroll (§4.2): `copy` verilmezse true.
    res.json(await onizleme(uidOf(req), req.params.keyboardId, sorgu(req.query.boost, false), sorgu(req.query.copy, true)));
  } catch (error) {
    next(error);
  }
}

export async function forgeVurusHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { strikeId, keyboardId, boost, copy } = req.body;
    const { cevap, yeni } = await vur(uidOf(req), { strikeId, keyboardId, boost, copy });
    res.status(yeni ? 201 : 200).json(cevap);
  } catch (error) {
    next(error);
  }
}

export async function forgeDefterHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
    const limit = req.query.limit === undefined ? undefined : Number(req.query.limit);
    const { satirlar, sonraki } = await defter(uidOf(req), { cursor, limit });
    if (sonraki) res.setHeader('X-Next-Cursor', sonraki);
    res.json(satirlar);
  } catch (error) {
    next(error);
  }
}

export async function forgeTohumlarHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await tohumlar(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function forgeIstemciTohumuHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await istemciTohumu(uidOf(req), req.body.clientSeed));
  } catch (error) {
    next(error);
  }
}

export async function forgeKitHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await kit(uidOf(req)));
  } catch (error) {
    next(error);
  }
}
