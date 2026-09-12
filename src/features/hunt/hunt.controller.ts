/**
 * AV DEFTERİ (THE HUNT) — uçlar ince kalır; karar servisin, içerik kanonun.
 * Emsal: `sefer.controller.ts` — oyuncu uçları `requirePermission` taşımaz,
 * `authenticator`ın arkasındadır.
 */
import { NextFunction, Response } from 'express';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';

import { huntBildir, huntBirak, huntDurumu } from './hunt.service';

/**
 * 🔴 CAST BİR İDDİADIR ([[feedback_cast_iddiadir]]): dış girdi `as` ile
 * susturulmaz, TİPİ DARALTILIR.
 */
function alan(govde: unknown, ad: string): unknown {
  return govde && typeof govde === 'object' && ad in govde
    ? (govde as Record<string, unknown>)[ad]
    : undefined;
}

function metin(govde: unknown, ad: string): string {
  const ham = alan(govde, ad);
  if (typeof ham !== 'string' || ham.length === 0) {
    throw new HttpError(422, `${ad} is required`, undefined, 'HUNT_GOVDE');
  }
  return ham;
}

function sayi(govde: unknown, ad: string): number {
  const ham = alan(govde, ad);
  if (typeof ham !== 'number' || !Number.isInteger(ham)) {
    throw new HttpError(422, `${ad} must be an integer`, undefined, 'HUNT_GOVDE');
  }
  return ham;
}

/** GET /hunt/durum — slotlar + tavan + hak durumu. */
export const getHuntDurumHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await huntDurumu(userId) });
  } catch (error) {
    next(error);
  }
};

/** POST /hunt/bildir  { slot, hedefTuru, hedefKodu, categoryId?, ilkMesafe } */
export const postHuntBildirHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const govde = req.body;
    const kategori = alan(govde, 'categoryId');
    const sonuc = await huntBildir(userId, {
      slot: sayi(govde, 'slot'),
      hedefTuru: metin(govde, 'hedefTuru'),
      hedefKodu: metin(govde, 'hedefKodu'),
      categoryId: typeof kategori === 'string' && kategori.length > 0 ? kategori : null,
      // ⚠ Mesafe DİZE gelir: P1X ölçeği JSON `number`ın güvenli tamsayı
      //   sınırını (2^53) aşabilir ve orada sessizce yuvarlanırdı.
      ilkMesafe: metin(govde, 'ilkMesafe'),
    });
    res.status(200).json({ data: sonuc });
  } catch (error) {
    next(error);
  }
};

/** DELETE /hunt/:slot — hedefi bırak. Hak İSTEMEZ. */
export const deleteHuntHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const slot = Number.parseInt(req.params.slot ?? '', 10);
    if (!Number.isInteger(slot) || slot < 1) {
      throw new HttpError(422, 'slot must be a positive integer', undefined, 'HUNT_GOVDE');
    }
    res.status(200).json({ data: await huntBirak(userId, slot) });
  } catch (error) {
    next(error);
  }
};
