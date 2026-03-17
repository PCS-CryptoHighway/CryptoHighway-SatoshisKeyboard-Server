import { Router } from 'express';
import { ssvCallbackHandler } from './ad-reward/caravan.ad-reward.controller';

const router = Router();

/**
 * Public caravan routes (auth gerekmez).
 * AdMob SSV callback — Google doğrudan çağırır.
 */
router.get('/ad-reward/callback', ssvCallbackHandler);

export default router;
