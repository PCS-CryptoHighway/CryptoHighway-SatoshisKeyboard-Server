/**
 * TRUE MIND (TME) — FAZ 1a-ii route'u.
 *
 *   GET /tme/home → TmeHome (bkz. tme.service.ts `getTmeHome`)
 *
 * İş mantığının TAMAMI serviste (dark-launch flag'i, çapa, roll, mühürler);
 * route thin kalır — `quest.route.ts` kardeşi.
 *
 * KARANLIK: `TME_ENABLED` kapalıyken servis `available:false` döner ve HİÇBİR
 * SATIR YARATMAZ (retroaktif borç imkânsız). Yazma endpoint'i YOKTUR:
 * `POST /tme/hold` (ya da herhangi bir attestation ucu) kalıcı olarak yasaktır —
 * her girdi sunucunun kendi yazdığı satırdan doğar.
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getTmeHome } from './tme.service';

const router = Router();

router.get('/home', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getTmeHome(userId) });
  } catch (error) {
    next(error);
  }
});

export default router;
