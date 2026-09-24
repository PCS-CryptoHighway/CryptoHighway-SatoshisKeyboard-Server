/**
 * `/sk/onboarding` denetleyicileri (M1-C · S1). Kural `onboarding.rules.ts`,
 * yazma `onboarding.service.ts`te; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { SK_BEATS, type SkBeat } from './onboarding.rules';
import { beatKaydet, onboardingDurumu, onboardingTamamla } from './onboarding.service';

export const beatKaydetSchema = z.object({
  body: z.object({
    beat: z.enum(SK_BEATS, {
      required_error: 'beat is required',
      invalid_type_error: 'unknown beat',
    }),
  }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

export async function onboardingDurumuHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await onboardingDurumu(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function beatKaydetHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await beatKaydet(uidOf(req), req.body.beat as SkBeat));
  } catch (error) {
    next(error);
  }
}

export async function onboardingTamamlaHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const sonuc = await onboardingTamamla(uidOf(req));
    res.status(sonuc.created ? 201 : 200).json(sonuc);
  } catch (error) {
    next(error);
  }
}
