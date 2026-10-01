/**
 * `/sk/wallet` denetleyicileri (M1-C · S1). Karar YOK: kanıt ve kural
 * `cuzdan.service.ts`te; burası token'ı okur ve HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { SkWalletProvider } from '@prisma/client';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { cuzdanBagla, cuzdanDurumu, cuzdanErtele } from './cuzdan.service';

export const cuzdanBaglaSchema = z.object({
  body: z.object({
    provider: z.nativeEnum(SkWalletProvider, {
      required_error: 'provider is required',
      invalid_type_error: 'provider must be APPLE or GOOGLE',
    }),
    // S-web-1: doğum tarihsiz (WEB) misafirin bağlamasında zorunlu; biçim ve
    // 17+ kapısı `linkGuestAccount` → `assertAdult`te (tek kaynak).
    birthDate: z.unknown().optional(),
  }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

export async function cuzdanDurumuHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await cuzdanDurumu(uidOf(req)));
  } catch (error) {
    next(error);
  }
}

export async function cuzdanBaglaHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const t = req.user;
    if (!t) throw new HttpError(401, 'Unauthorized');
    const sonuc = await cuzdanBagla(
      {
        uid: t.uid,
        email: t.email ?? null,
        emailVerified: t.email_verified === true,
        signInProvider: t.firebase?.sign_in_provider ?? null,
        identities: (t.firebase?.identities as Record<string, unknown> | undefined) ?? null,
      },
      req.body.provider as SkWalletProvider,
      undefined,
      req.body.birthDate,
    );
    res.status(sonuc.created ? 201 : 200).json(sonuc);
  } catch (error) {
    next(error);
  }
}

export async function cuzdanErteleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    res.json(await cuzdanErtele(uidOf(req)));
  } catch (error) {
    next(error);
  }
}
