import { Router } from 'express';
import keyRouter from './key/key.route';
import roomRouter from './minerift/room/room.route';
import { validateApiKey } from './photon.middleware';

const router = Router();

router.use('/key', keyRouter);
router.use('/minerift', validateApiKey(['room:create', 'room:join', 'submit:score']), roomRouter);

export default router;
