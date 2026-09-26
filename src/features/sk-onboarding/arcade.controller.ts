/**
 * `/sk/onboarding/arcade` denetleyicileri (M1-C · C5d). Kural
 * `arcade-tur.rules.ts`, yazma `arcade.service.ts`, fiyat `strike.fiyat.ts`
 * (strike ile AYNI kaynak); burası yalnız HTTP'ye çevirir ve kilit/kapanış
 * zamanlayıcısını kurar.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { ARCADE_MIKTARLAR, ARCADE_TARAFLARI } from './arcade-tur.rules';
import { girisDurumu, girisYap, turleriIsle, turuOku } from './arcade.service';
import { redisFiyatKaynagi } from './strike.fiyat';

export const arcadeGirisSchema = z.object({
  body: z.object({
    roundId: z.string().min(1, 'roundId is required'),
    side: z.enum(ARCADE_TARAFLARI, {
      required_error: 'side is required',
      invalid_type_error: 'side must be up or down',
    }),
    stake: z
      .number({ required_error: 'stake is required', invalid_type_error: 'stake must be a number' })
      .refine((s) => ARCADE_MIKTARLAR.includes(s), { message: `stake must be one of ${ARCADE_MIKTARLAR.join(', ')}` }),
  }),
});

const kaynak = redisFiyatKaynagi();

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

/**
 * Oyuncu uygulamayı kapatsa da tur kilidinde ve kapanışında işlenir. Süreç
 * yeniden başlarsa zamanlayıcı kaybolur — o zaman ilk okuma (`round` /
 * `entry` / yeni giriş) aynı işlemi `lockAt`/`closeAt` ANININ fiyatıyla
 * yapar (strike deseni). Testler saati enjekte eder; zamanlayıcı test
 * ortamında kurulmaz. Aynı an için tek zamanlayıcı (girişler çoğalsa da).
 */
const kurulu = new Set<number>();
function zamanla(anMs: number) {
  if (process.env.NODE_ENV === 'test' || kurulu.has(anMs)) return;
  kurulu.add(anMs);
  const gecikme = Math.max(0, anMs - Date.now()) + 250;
  setTimeout(() => {
    kurulu.delete(anMs);
    turleriIsle(kaynak, new Date()).catch((error) =>
      logger.error('sk.arcade.timer_failed', { anMs, error: String(error) }),
    );
  }, gecikme).unref();
}

export async function arcadeTurHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await turuOku(uidOf(req), kaynak));
  } catch (error) {
    next(error);
  }
}

export async function arcadeGirisHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const g = await girisYap(uidOf(req), req.body.roundId, req.body.side, req.body.stake, kaynak);
    zamanla(new Date(g.lockAt).getTime());
    zamanla(new Date(g.closeAt).getTime());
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
