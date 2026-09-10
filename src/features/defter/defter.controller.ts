/**
 * WHAT REMAINS — uçlar ince (thin) kalır; karar servisin, içerik kataloğun.
 * Emsal: `quest.route.ts` / `daily-challenge.controller.ts` — oyuncu uçları
 * `requirePermission` taşımaz, `authenticator`ın arkasındadır.
 */
import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  DEFTER_ADI,
  DEFTER_BASAMAKLARI,
  DEFTER_MANTRA,
  DEFTER_SAYACLARI,
} from './defter.katalogu';
import { basamakTopla, defteriOku } from './defter.service';

/**
 * GET /ledger
 * Ömür sayaçları + basamak durumları. Katalog metni de aynı yanıtta gider:
 * içeriğin TEK kaynağı sunucudur, istemci eşik/ödül UYDURMAZ.
 */
export const getDefterHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const durum = await defteriOku(userId);
    res.status(200).json({
      data: {
        ...durum,
        katalog: {
          ad: DEFTER_ADI,
          mantra: DEFTER_MANTRA,
          sayaclar: DEFTER_SAYACLARI.map(s => ({
            kod: s.kod,
            adEn: s.adEn,
            adTr: s.adTr,
            tur: s.tur,
            kanal: s.kanal,
          })),
          basamaklar: DEFTER_BASAMAKLARI.map(b => ({
            kod: b.kod,
            sayac: b.sayac,
            esik: b.esik,
            adEn: b.adEn,
            satirEn: b.satirEn,
            satirTr: b.satirTr,
            odulGold: b.odulGold,
            kanal: b.kanal,
          })),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /ledger/claim  { rung: 'CHAINS_50' }
 * Eşik SUNUCUDA doğrulanır; ödeme idempotent (aynı basamak iki kez ödenmez).
 */
export const claimBasamakHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    // 🔴 CAST BİR İDDİADIR ([[feedback_cast_iddiadir]]): dış girdi `as` ile
    // susturulmaz, TİPİ DARALTILIR. Gövde bir nesne olmayabilir.
    const govde: unknown = req.body;
    const ham =
      govde && typeof govde === 'object' && 'rung' in govde
        ? (govde as { rung?: unknown }).rung
        : undefined;
    if (typeof ham !== 'string' || ham.length === 0 || ham.length > 64) {
      throw new HttpError(400, 'rung is required', undefined, 'DEFTER_RUNG_INVALID');
    }

    const sonuc = await basamakTopla(userId, ham);
    res.status(200).json({ data: sonuc });
  } catch (error) {
    next(error);
  }
};
