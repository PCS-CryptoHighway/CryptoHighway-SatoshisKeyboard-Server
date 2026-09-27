import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  coinKapsamda,
  classicKapsamda,
  teklifYonuGecerli,
  CLASSIC_COINLER,
  GECERLI_TEKLIF_YONLERI,
} from '../market/coin-kapsami';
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
 * POST /daily-challenge/admin/market-offer
 * Apple compliance: bu endpoint sadece WEB admin paneli tarafından çağrılır.
 * iOS app erişmez. App user-auth'undan TAMAMEN ayrı: Firebase ID token
 * KULLANMAZ; bunun yerine `ADMIN_API_SECRET` env var ile X-Admin-Secret
 * header üzerinden doğrulanır. Hiçbir uygulama hesabı admin olamaz.
 */
export const setDailyMarketOfferHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    // 2026-06-11 — Internal config detail expose etme. Env var unset ise
    // generic 401 ile yanıt; saldırgan endpoint'in admin secret beklediğini
    // anlamasın. Logger'a internal warning bırak. Audit BLOCKER.
    const expectedSecret = process.env.ADMIN_API_SECRET;
    if (!expectedSecret) {
      // eslint-disable-next-line no-console
      console.warn('[admin] ADMIN_API_SECRET env var unset — admin endpoints disabled');
      throw new HttpError(401, 'Unauthorized');
    }
    const provided = req.header('X-Admin-Secret');
    if (!provided || provided !== expectedSecret) {
      throw new HttpError(401, 'Unauthorized');
    }

    const { coin, side, sizeP1x, leverage, note } = req.body ?? {};
    // 🔴 2026-09-07 (0.14) — KAPSAM KAPISI. Buradaki denetim eskiden yalnız
    // `typeof === 'string'` idi ve şemanın kendi yorumu bunu itiraf ediyordu:
    // *"admin picks; backend doesn't validate enum"*. Yani tek bir satırla
    // ("DOGE") kapsam KOD DEĞİŞMEDEN genişleyebilir ve o satır
    // `/daily-challenge/today` ile HER oyuncuya giderdi — o an feragat,
    // açılış sayfası, site ve App Store açıklamasının hepsi yalan olurdu.
    // Kapsamın tek kaynağı: `features/market/coin-kapsami.ts`.
    // 2026-09-27 — JUP ilan edildi ama Classic fiyat yolu onu fiyatlamaz;
    // günlük teklif Classic'te işlem görür ⇒ ikinci kapı Classic alt kümesi.
    if (!coinKapsamda(coin) || !classicKapsamda(coin)) {
      throw new HttpError(
        400,
        `coin must be one of: ${CLASSIC_COINLER.join(', ')}`,
      );
    }
    // İKİZ: `side` de aynı deliği taşıyordu (şema "ATTACK|REINFORCE" diyor,
    // kod yalnız "string" diyordu). Tek yerde kapatılan kusur ikizinde
    // yaşar ([[feedback_ikiz_ekran]]).
    if (!teklifYonuGecerli(side)) {
      throw new HttpError(
        400,
        `side must be one of: ${GECERLI_TEKLIF_YONLERI.join(', ')}`,
      );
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
      // Kapı geçildi: kanonik BÜYÜK HARF biçimde saklanır ki okuma tarafı
      // 'btc' ile 'BTC'yi iki ayrı şey sanmasın.
      coin: coin.trim().toUpperCase(),
      side: side.trim().toUpperCase(),
      sizeP1x: numSize,
      leverage: numLev,
      note: note != null ? String(note) : undefined,
      createdBy: 'web-admin',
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
