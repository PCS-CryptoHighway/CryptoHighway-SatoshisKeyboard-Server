import { Router } from 'express';
import keyRouter from './key/key.route';
import mineriftRouter from './minerift/minerift.route';
import { validateApiKey } from './photon.middleware';
import fightArenaRouter from './fightarena/fight-arena.route';
import mergefallRouter from './mergefall/mergefall.route';

const router = Router();

router.use('/key', keyRouter);
router.use(
  '/minerift',
  validateApiKey(
    ['minerift:room:create', 'minerift:room:join', 'minerift:score:submit'],
    'minerift',
  ),
  mineriftRouter,
);
router.use(
  '/fightarena',
  validateApiKey(
    [
      'fightarena:create',
      'fightarena:join',
      'fightarena:quit',
      'fightarena:ready-to-start',
      'fightarena:run',
      'fightarena:complete',
    ],
    'fight-arena',
  ),
  fightArenaRouter,
);
router.use(
  '/mergefall',
  validateApiKey(['mergefall:create', 'mergefall:score:submit', 'mergefall:finish'], 'mergefall'),
  mergefallRouter,
);
export default router;
