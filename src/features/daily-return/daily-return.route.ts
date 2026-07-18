/**
 * Daily Return — FAZ-2 (DAILY_ENABLED arkasında; gate serviste).
 *
 *   GET  /daily-return/home  → { available, serverNow, today?, streak?, track? }
 *   POST /daily-return/claim → DailyClaimResultDto (403 NOT_AVAILABLE flag kapalıyken)
 */

import { Router } from 'express';
import { getHomeHandler, postClaimHandler } from './daily-return.controller';

const router = Router();

router.get('/home', getHomeHandler);
router.post('/claim', postClaimHandler);

export default router;
