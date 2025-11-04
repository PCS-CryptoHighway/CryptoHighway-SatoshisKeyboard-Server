import { Router } from 'express';
import itemRouter from './item/caravan.item.route';
import topUpRouter from './topup/caravan.topup.route';

const router = Router();

/**
 * Caravan Routes
 * GET/POST/PUT/DELETE /items -> Item işlemleri
 * GET/POST/PUT/DELETE /top-up    -> TopUp işlemleri
 */
router.use('/items', itemRouter);
//TODO: testler ve iş kuralları yazılacak
router.use('/topups', topUpRouter);

export default router;
