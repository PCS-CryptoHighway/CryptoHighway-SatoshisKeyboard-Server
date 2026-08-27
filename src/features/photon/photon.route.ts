import { Router, type Response, type NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import keyRouter from './key/key.route';
import mineriftRouter from './minerift/minerift.route';
import { validateApiKey } from './photon.middleware';
import fightArenaRouter from './fightarena/fight-arena.route';
import mergefallRouter from './mergefall/mergefall.route';

export const PHOTON_FLAG = 'PHOTON_ENABLED';

/**
 * Bayrak kapısı — **açılmamış sistem yüzey olamaz**, ve tersi de: yüzeysiz
 * uç açılmaz.
 *
 * 🔴 NEDEN BURADA VE NEDEN TEK YERDE: `/photon` üç alt yol taşıyor
 * (`minerift` · `fightarena` · `mergefall`) ve her birinin kendi kapısını
 * yazsaydım üç kopya doğar, biri bir gün ayrışırdı
 * ([[feedback_muhur_kapsami_tiptir]]). Kapı, hepsinin GEÇTİĞİ yere konur.
 *
 * ⚠ `validateApiKey`in YERİNE GEÇMEZ, ÜSTÜNE BİNER: anahtar doğrulaması
 * kimin çağırdığını, bayrak sistemin AÇIK olup olmadığını sorar.
 *
 * ⚠ Kapalıyken **404**, 403 değil: 403 *"var ama yetkin yok"* der ve olmayan
 * bir sistemin varlığını İFŞA eder (Clash/FightArena emsali).
 *
 * ⚠ Satır YOKSA da kapalıdır (`?.enabled` falsy) — varsayılan REDDETMEK.
 */
export async function photonBayragi(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const flags = await evaluateFlagsForUser(userId);
    if (!flags[PHOTON_FLAG]?.enabled) {
      throw new HttpError(404, 'Photon not available', undefined, 'PHOTON_DISABLED');
    }
    next();
  } catch (e) {
    next(e);
  }
}

const router = Router();

// 🔴 KAPI HER ŞEYDEN ÖNCE — `/key` dahil. API anahtarı ÜRETMEK de sistemin
// bir parçasıdır; kapalı bir sistem için anahtar dağıtmak, kapıyı kapalı
// tutup yanındaki pencereyi açık bırakmaktır.
router.use(photonBayragi);

router.use('/key', keyRouter);
router.use(
  '/minerift',
  validateApiKey(
    ['minerift:room:create', 'minerift:room:join', 'minerift:score:submit'],
    'minerift',
  ),
  mineriftRouter,
);
router.use(
  '/fightarena',
  validateApiKey(
    [
      'fightarena:create',
      'fightarena:join',
      'fightarena:quit',
      'fightarena:ready-to-start',
      'fightarena:run',
      'fightarena:complete',
    ],
    'fight-arena',
  ),
  fightArenaRouter,
);
router.use(
  '/mergefall',
  validateApiKey(['mergefall:create', 'mergefall:score:submit', 'mergefall:finish'], 'mergefall'),
  mergefallRouter,
);
export default router;
