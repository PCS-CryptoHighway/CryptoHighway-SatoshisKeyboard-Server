/**
 * SEFER (THE OUTBOUND) — uçlar ince kalır; karar servisin, içerik kataloğun.
 * Emsal: `defter.controller.ts` — oyuncu uçları `requirePermission` taşımaz,
 * `authenticator`ın arkasındadır.
 */
import { NextFunction, Response } from 'express';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';

import {
  KALIBRASYON_BASAMAKLARI,
  SEFER_KIMLIK,
  SEFER_METINLERI,
  SEFER_PENCERELERI,
  SEFER_SLOTLARI,
} from './sefer.icerik';
import { kalibrasyonYatir } from './sefer.kalibrasyon';
import { seferDurumu, seferGonder, seferTopla } from './sefer.service';

/**
 * 🔴 CAST BİR İDDİADIR ([[feedback_cast_iddiadir]]): dış girdi `as` ile
 * susturulmaz, TİPİ DARALTILIR. Gövde bir nesne olmayabilir.
 */
function gövdedenMetin(govde: unknown, alan: string): string {
  const ham =
    govde && typeof govde === 'object' && alan in govde
      ? (govde as Record<string, unknown>)[alan]
      : undefined;
  if (typeof ham !== 'string' || ham.length === 0) {
    throw new HttpError(422, `${alan} is required`, undefined, 'SEFER_GOVDE');
  }
  return ham;
}

function gövdedenSayi(govde: unknown, alan: string): number {
  const ham =
    govde && typeof govde === 'object' && alan in govde
      ? (govde as Record<string, unknown>)[alan]
      : undefined;
  if (typeof ham !== 'number' || !Number.isInteger(ham)) {
    throw new HttpError(422, `${alan} must be an integer`, undefined, 'SEFER_GOVDE');
  }
  return ham;
}

/**
 * GET /sefer/durum — açık seferler + slot tavanı + katalog.
 *
 * Katalog ile DURUM aynı cevapta gider: istemci eşik/oran UYDURMAZ, okur.
 */
export const getSeferDurumHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const durum = await seferDurumu(userId);
    res.status(200).json({
      data: {
        ...durum,
        katalog: {
          kimlik: SEFER_KIMLIK,
          pencereler: SEFER_PENCERELERI,
          basamaklar: KALIBRASYON_BASAMAKLARI,
          slotlar: SEFER_SLOTLARI,
          metinler: SEFER_METINLERI,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/** POST /sefer/gonder  { userItemId, saat } */
export const postSeferGonderHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const userItemId = gövdedenMetin(req.body, 'userItemId');
    const saat = gövdedenSayi(req.body, 'saat');
    const sonuc = await seferGonder(userId, userItemId, saat);
    res.status(200).json({ data: sonuc });
  } catch (error) {
    next(error);
  }
};

/** POST /sefer/topla  { seferId } — ödeme idempotent, erken toplama YOK. */
export const postSeferToplaHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const seferId = gövdedenMetin(req.body, 'seferId');
    const sonuc = await seferTopla(userId, seferId);
    res.status(200).json({ data: sonuc });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /sefer/kalibrasyon — sıradaki basamağın penceresini aç (KARAR 128).
 * Gövde yok: hedef her zaman `basamak + 1`, bedel katalogdan. Bayrak kapalıysa 404.
 */
export const postSeferKalibrasyonHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const sonuc = await kalibrasyonYatir(userId);
    res.status(200).json({ data: sonuc });
  } catch (error) {
    next(error);
  }
};
