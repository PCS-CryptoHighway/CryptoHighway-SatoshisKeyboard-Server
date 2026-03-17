import { Router } from 'express';
import itemRouter from './item/caravan.item.route';
import topUpRouter from './topup/caravan.topup.route';

const router = Router();

/**
 * Caravan Routes (authenticated)
 * GET/POST/PUT/DELETE /items  -> Item işlemleri
 * GET/POST/PUT/DELETE /topups -> TopUp işlemleri
 *
 * NOT: /ad-reward/callback public route'dadır (caravan.public.route.ts)
 * çünkü Google AdMob SSV callback auth header içermez.
 */
router.use('/items', itemRouter);
router.use('/topups', topUpRouter);

export default router;
