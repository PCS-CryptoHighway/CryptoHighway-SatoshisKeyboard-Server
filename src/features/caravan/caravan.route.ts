import { Router } from 'express';
import rotationRouter from './rotation/caravan.rotation.route';

const router = Router();

router.use('/rotations', rotationRouter);

export default router;
