import { Router } from 'express';
import keyRouter from './key/key.route';
import mineriftRouter from './minerift/minerift.route';
import { validateApiKey } from './photon.middleware';
import fightArenaRouter from './fight-arena/fight-arena.route';

const router = Router();

router.use('/key', keyRouter);
router.use(
  '/minerift',
  validateApiKey(['room:create', 'room:join', 'score:submit'], 'minerift'),
  mineriftRouter,
);
router.use(
  '/fight-arena',
  validateApiKey(
    [
      'fight-arena:create',
      'fight-arena:join',
      'fight-arena:quit',
      'fight-arena:ready-to-start',
      'fight-arena:run',
      'fight-arena:complete',
    ],
    'fight-arena',
  ),
  fightArenaRouter,
);
export default router;
