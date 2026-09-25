/**
 * `/sk/onboarding/strike` denetleyicileri (M1-C). Kural `strike.rules.ts`,
 * yazma `strike.service.ts`, fiyat `strike.fiyat.ts`; burası yalnız HTTP'ye
 * çevirir ve süre dolumu zamanlayıcısını kurar.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { redisFiyatKaynagi } from './strike.fiyat';
import { STRIKE_TARAFLARI } from './strike.rules';
import { strikeBaslat, strikeDurumu, strikeKapatUc, strikeSuresiDoldu } from './strike.service';

export const strikeAcSchema = z.object({
  body: z.object({
    side: z.enum(STRIKE_TARAFLARI, {
      required_error: 'side is required',
      invalid_type_error: 'side must be long or short',
    }),
  }),
});

const kaynak = redisFiyatKaynagi();

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

/**
 * Oyuncu uygulamayı kapatsa da strike süresinde kapanır. Süreç yeniden
 * başlarsa zamanlayıcı kaybolur — o zaman ilk okuma (`GET`/`close`/yeni
 * strike) aynı kapanışı `endsAt` anının fiyatıyla yapar. Testler süreyi
 * `now` enjekte ederek ölçer; zamanlayıcı test ortamında kurulmaz.
 */
function zamanla(strikeId: string, endsAt: string) {
  if (process.env.NODE_ENV === 'test') return;
  const gecikme = Math.max(0, new Date(endsAt).getTime() - Date.now()) + 250;
  setTimeout(() => {
    strikeSuresiDoldu(strikeId, kaynak).catch((error) =>
      logger.error('sk.strike.timer_failed', { strikeId, error: String(error) }),
    );
  }, gecikme).unref();
}

export async function strikeAcHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const acilis = await strikeBaslat(uidOf(req), req.body.side, kaynak);
    zamanla(acilis.strikeId, acilis.endsAt);
    res.status(201).json(acilis);
  } catch (error) {
    next(error);
  }
}

export async function strikeDurumuHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await strikeDurumu(uidOf(req), req.params.id, kaynak));
  } catch (error) {
    next(error);
  }
}

export async function strikeKapatHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await strikeKapatUc(uidOf(req), req.params.id, kaynak));
  } catch (error) {
    next(error);
  }
}
