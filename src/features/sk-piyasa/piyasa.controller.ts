/**
 * `/sk/launch/*` ve `/sk/manip/*` denetleyicileri (M3-C · S4-C). Kural
 * `launchpad.rules.ts` / `manip-defter.rules.ts` / `manip-market.rules.ts`,
 * yazma `piyasa.service.ts` / `manip.service.ts`; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { DEMO } from '../sk-cekirdek/sk.config';
import { AD_EN_COK, feed, islemYap, lansmanDetayi, lansmanYap, ucretTalepEt } from './piyasa.service';
import { balinaUyarilari, benimDurumum, board, defter, emirIptal, emirVer, enstrumanlar, pozisyonAc, pozisyonKapat, pozisyonlarim, serit } from './manip.service';

const para = z.number({ required_error: 'amount is required', invalid_type_error: 'amount must be a number' }).positive('amount must be positive').finite();

export const lansmanSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'name is required').max(AD_EN_COK, `name must be at most ${AD_EN_COK} characters`),
    ticker: z.string().trim().min(2, 'ticker is required').max(8),
    devBuy: z.number().refine((n) => (DEMO.manipulation.devBuys as readonly number[]).includes(n), { message: `devBuy must be one of ${DEMO.manipulation.devBuys.join(', ')}` }).default(0),
    antiSniper: z.boolean().default(false),
    vestPct: z.number().refine((n) => (DEMO.manipulation.vestPcts as readonly number[]).includes(n), { message: `vestPct must be one of ${DEMO.manipulation.vestPcts.join(', ')}` }).default(0),
  }),
});

export const islemSchema = z.object({
  body: z.object({
    side: z.enum(['buy', 'sell'], { required_error: 'side is required', invalid_type_error: 'side must be buy or sell' }),
    amount: para,
    dev: z.boolean().optional(),
  }),
});

export const emirSchema = z.object({
  body: z.object({
    side: z.enum(['BUY', 'SELL'], { required_error: 'side is required', invalid_type_error: 'side must be BUY or SELL' }),
    price: z.number().positive('price must be positive').finite(),
    size: z.number().positive('size must be positive').finite(),
  }),
});

export const pozisyonSchema = z.object({
  body: z.object({
    side: z.enum(['long', 'short'], { required_error: 'side is required', invalid_type_error: 'side must be long or short' }),
    margin: z.number().refine((n) => (DEMO.manipulation.margins as readonly number[]).includes(n), { message: `margin must be one of ${DEMO.manipulation.margins.join(', ')}` }),
  }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

type H = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const sar =
  (f: (req: AuthRequest) => Promise<unknown>, status = 200): H =>
  async (req, res, next) => {
    try {
      res.status(status).json(await f(req));
    } catch (error) {
      next(error);
    }
  };

// launch
export const lansmanFeedHandler = sar((req) => feed(uidOf(req)));
// `validator` yalnız doğrular, varsayılanları gövdeye yazmaz — şema burada yeniden çözülür (devBuy/antiSniper/vestPct).
export const lansmanYapHandler = sar((req) => lansmanYap(uidOf(req), lansmanSchema.shape.body.parse(req.body)), 201);
export const lansmanDetayHandler = sar((req) => lansmanDetayi(uidOf(req), req.params.id));
export const lansmanIslemHandler = sar((req) => islemYap(uidOf(req), req.params.id, req.body), 201);
export const ucretTalebiHandler = sar((req) => ucretTalepEt(uidOf(req), req.params.id));

// manip
export const enstrumanlarHandler = sar((req) => enstrumanlar(uidOf(req)));
export const defterHandler = sar((req) => defter(uidOf(req), req.params.inst));
export const emirVerHandler = sar((req) => emirVer(uidOf(req), req.params.inst, req.body), 201);
export const emirIptalHandler = sar((req) => emirIptal(uidOf(req), req.params.id));
export const pozisyonAcHandler = sar((req) => pozisyonAc(uidOf(req), req.params.inst, req.body), 201);
export const pozisyonKapatHandler = sar((req) => pozisyonKapat(uidOf(req), req.params.id));
export const pozisyonlarimHandler = sar((req) => pozisyonlarim(uidOf(req)));
export const seritHandler = sar((req) => serit(uidOf(req), req.params.inst, req.query.limit ? Number(req.query.limit) : undefined));
export const balinaHandler = sar((req) => balinaUyarilari(uidOf(req), req.params.inst));
export const boardHandler = sar((req) => board(uidOf(req)));
export const benimDurumumHandler = sar((req) => benimDurumum(uidOf(req), req.params.inst));
