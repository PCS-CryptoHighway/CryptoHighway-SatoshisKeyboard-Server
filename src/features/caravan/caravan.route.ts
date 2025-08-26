import { Router } from 'express';
import rotationRouter from './rotation/caravan.rotation.route';
import topUpRouter from './topup/caravan.topup.route';

const router = Router();

/**
 * Caravan Routes
 * GET/POST/PUT/DELETE /rotations -> Rotation işlemleri
 * GET/POST/PUT/DELETE /top-up    -> TopUp işlemleri
 */
router.use('/rotations', rotationRouter);
//TODO: testler ve iş kuralları yazılacak
router.use('/top-up', topUpRouter);

export default router;
