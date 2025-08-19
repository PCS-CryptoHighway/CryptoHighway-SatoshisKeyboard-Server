import { Router } from 'express';
import rotationRouter from './rotation/caravan.rotation.route';
import topUpRouter from './topup/caravan.topup.route';

const router = Router();

router.use('/rotations', rotationRouter);
//TODO: testler ve iş kuralları yazılacak
router.use('/top-up', topUpRouter);

export default router;
