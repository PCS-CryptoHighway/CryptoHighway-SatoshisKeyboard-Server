import { NextFunction, Response } from 'express';
import {
  createOrUpdateUserNotificationPreference,
  getUserNotificationPreference,
} from './preference.service';
import { AuthRequest } from '../../../core/types/request';
import { HttpError } from '../../../core/types/error';
import { getActiveDeviceTokensByUserId } from '../device/device.service';

//TODO: Testler yazılacak

export const createOrUpdateUserNotificationPreferenceHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createOrUpdateUserNotificationPreference({
      ...req.body,
      userId: req.user?.uid,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getUserNotificationPreferenceHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user?.uid) throw new HttpError(401, 'Unauthorized');
    const result = await getUserNotificationPreference(req.user.uid);
    // X325: sunucu `locale`/`timezone` uydurmaz, satırda NULL olabilir. Ama
    // iOS (bugünkü + App Store 1.3) ve RN bu alanları `String` (non-optional)
    // çözer — yanıt biçimi aynı kalır (KARAR 149/151). Dolgu YALNIZ yanıtta,
    // DB'ye yazılmaz: dil ← `req.locale` (Accept-Language), saat dilimi ← en
    // son görülen etkin cihaz, yoksa `Etc/UTC` (emsal `bildirim.ts`).
    const locale = result.locale ?? (req.locale === 'tr' ? 'tr-TR' : 'en-US');
    const timezone =
      result.timezone ??
      (await getActiveDeviceTokensByUserId(req.user.uid))[0]?.timezone ??
      'Etc/UTC';
    res.status(200).json({ data: { ...result, locale, timezone } });
  } catch (error) {
    next(error);
  }
};
