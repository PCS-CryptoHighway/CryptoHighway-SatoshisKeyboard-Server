import { Router } from 'express';
import keyRouter from './key/key.route';
import roomRouter from './room/room.route';
import { validateApiKey } from './photon.middleware';

const router = Router();

router.use('/key', keyRouter);
router.use('/room', validateApiKey(['room:create', 'room:join']), roomRouter);
export default router;
