/**
 * THE TALLY — uçlar İNCE kalır; karar servisin, sayılar kataloğun.
 * Emsal: `defter.controller.ts` — oyuncu uçları `requirePermission` taşımaz,
 * `authenticator`ın arkasındadır.
 */
import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { cetelemiOku, nisanCek } from './tally.service';

/**
 * GET /tally
 * Vuruş toplamı + kalıcı izler + çekilmiş nişanlar + düğüm eşikleri.
 * Eşikler de yanıtta gider: TEK kaynak sunucudur, istemci eşik UYDURMAZ.
 */
export const getTallyHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const durum = await cetelemiOku(userId);
    res.status(200).json({ data: durum });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /tally/draw  { knot }
 * Eşik SUNUCUDA doğrulanır; çekim idempotenttir ve çekilen nişan geri
 * alınmaz. Süre şartı YOKTUR — büyük ödül kapanmaz.
 */
export const drawSigilHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    // Gövdeden gelen sayı DARALTILIR — `as` denetlemez, susturur.
    const ham = (req.body as { knot?: unknown } | undefined)?.knot;
    const dugum = typeof ham === 'number' ? ham : Number(ham);
    if (!Number.isInteger(dugum)) {
      throw new HttpError(400, 'knot must be an integer', undefined, 'TALLY_BAD_KNOT');
    }
    const sonuc = await nisanCek(userId, dugum);
    res.status(200).json({ data: sonuc });
  } catch (err) {
    next(err);
  }
};
