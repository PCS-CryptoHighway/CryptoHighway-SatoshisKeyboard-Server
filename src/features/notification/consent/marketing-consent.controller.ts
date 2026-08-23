import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { HttpError } from '../../../core/types/error';
import {
  getMarketingConsent,
  grantMarketingConsent,
  revokeMarketingConsent,
} from './marketing-consent.service';

/** Rıza DURUMU — kart bunu okuyup kendini çizer (ya da hiç çizmez). */
export async function getMarketingConsentHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getMarketingConsent(req.user.uid) });
  } catch (error) {
    next(error);
  }
}

/** RIZA VER — açık, aktif onay (KVKK/İYS). */
export async function grantMarketingConsentHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Unauthorized');
    // ⚠ `textVersion` İSTEMCİDEN ALINMAZ — sunucu kendi sürümünü yazar.
    res.status(200).json({ data: await grantMarketingConsent(req.user.uid, req.body?.source) });
  } catch (error) {
    next(error);
  }
}

/** RIZAYI GERİ AL — her koşulda çalışır, anında işler. */
export async function revokeMarketingConsentHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await revokeMarketingConsent(req.user.uid) });
  } catch (error) {
    next(error);
  }
}
