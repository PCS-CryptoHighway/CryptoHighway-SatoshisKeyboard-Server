/**
 * `/sk/train/*` — TRAIN · TS-0 iskeleti (2026-10-02, TRAIN-MIMARI-NOTU §3.1 · §3.4).
 * `sk.kimlikli.route.ts`ye tek mount satırıyla, `SK_TRAIN_ENABLED` kapısının
 * arkasına (kapalıyken 404; istemci "kapalı" okur, hata göstermez).
 *
 * UÇ AÇMA KURALI: yapılmamış şey gösterilmez. Bu router bugün BOŞTUR — bayrak
 * açık olsa da her yol 404. Uç, gövdesi gerçek servisle yazıldığı commit'te
 * buraya eklenir; sahte/boş cevap dönen iskelet uç YOK. Sözleşme (gövde ve
 * cevap şemaları) `train.schema.ts`te. Dilimler (§8.1):
 *   GET  /home · /yollar · /ilerleme ............................ TS-5
 *   (TS-5 2026-10-02: üçü yazıldı — `ilerleme.service.ts`; yazılmamış her yol yine 404.)
 *   POST /sefer/:id/tur · POST /tur/:id/karar ................... TS-1 + TS-2x (kalıp işleyicisi)
 *   GET  /sinyaller ............................................. TS-2b
 *   GET  /dersler · /dersler/:id · POST /dersler/:id/sefer · GET /sefer/:id — §8.1'de sahibi yazılı değil (orkestra)
 */
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { dilOf } from '../sk-ilerleme/ilerleme.metin.tr';
import { trainHome, trainIlerleme, trainYollar } from './ilerleme.service';

export const SK_TRAIN_BAYRAGI = 'SK_TRAIN_ENABLED';

const router = Router();

/** `{ data }` zarfı; uid authenticator'dan (Firebase ID token). */
const oku = (f: (uid: string, req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const uid = (req as AuthRequest).user?.uid;
    if (!uid) throw new HttpError(401, 'Unauthorized');
    res.json({ data: await f(uid, req) });
  } catch (e) {
    next(e);
  }
};

// TS-5 (§3.4 · §3.9): ilerleme + yol/ustalık kilidi. Satın alma/claim/kilit açtırma ucu YOK.
router.get('/home', oku((uid, req) => trainHome(uid, dilOf(req.locale))));
router.get('/yollar', oku((uid, req) => trainYollar(uid, dilOf(req.locale))));
router.get('/ilerleme', oku((uid) => trainIlerleme(uid)));

export default router;
