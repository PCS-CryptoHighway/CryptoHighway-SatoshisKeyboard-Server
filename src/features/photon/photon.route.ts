import { Router } from 'express';
import keyRouter from './key/key.route';
import mineriftRouter from './minerift/minerift.route';
import { validateApiKey } from './photon.middleware';

const router = Router();

router.use('/key', keyRouter);
router.use(
  '/minerift',
  validateApiKey(['room:create', 'room:join', 'score:submit']),
  mineriftRouter,
);

export default router;
