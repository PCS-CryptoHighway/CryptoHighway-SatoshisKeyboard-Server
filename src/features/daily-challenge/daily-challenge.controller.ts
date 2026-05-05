import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  getTodayChallenge,
  getUserChallengeStatus,
  claimDailyReward,
  setDailyMarketOffer,
} from './daily-challenge.service';

/**
 * GET /daily-challenge/today
 * Returns the modifier active for the current UTC day.
 */
export const getTodayChallengeHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getTodayChallenge();
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /admin/daily-market-offer
 * Admin-only: create new sticky daily market offer.
 * Body: { coin, side, sizeP1x, leverage, note? }
 *
 * 2026-05-05 — Apple compliance: bu endpoint sadece web admin paneli
 * tarafından çağrılır. iOS app erişmez. Auth + role check route layer'ında.
 */
export const setDailyMarketOfferHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    const { coin, side, sizeP1x, leverage, note } = req.body ?? {};
    if (!coin || typeof coin !== 'string') {
      throw new HttpError(400, 'coin is required (string)');
    }
    if (!side || typeof side !== 'string') {
      throw new HttpError(400, 'side is required (string)');
    }
    const numSize = Number(sizeP1x);
    if (!Number.isFinite(numSize) || numSize <= 0) {
      throw new HttpError(400, 'sizeP1x must be a positive number');
    }
    const numLev = Number(leverage);
    if (!Number.isInteger(numLev) || numLev <= 0) {
      throw new HttpError(400, 'leverage must be a positive integer');
    }

    const result = await setDailyMarketOffer({
      coin,
      side,
      sizeP1x: numSize,
      leverage: numLev,
      note: note != null ? String(note) : undefined,
      createdBy: userId,
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /daily-challenge/status
 * Returns the user's progress vs today's target + claim eligibility.
 */
export const getUserChallengeStatusHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const result = await getUserChallengeStatus(userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /daily-challenge/claim
 * Verifies threshold met server-side → grants P1X reward.
 */
export const claimDailyRewardHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const result = await claimDailyReward(userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
