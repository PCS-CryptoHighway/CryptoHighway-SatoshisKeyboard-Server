import { Router } from 'express';
import { getLeaderboardHandler } from './leaderboard.controller';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';

import {
  createRewardConfigHandler,
  getRewardConfigHandler,
  manualDistributionHandler,
  updateRewardConfigHandler,
} from './reward/leaderboard.reward.controller';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createRewardConfigSchema,
  updateRewardConfigSchema,
  manualDistributionSchema,
} from './reward/leaderboard.reward.schema';

const router = Router();

// --- Reward Config (Admin Only) ---
router.post(
  '/rewards/config',
  requirePermission('leaderboard/UPDATE', ['ADMIN']),
  validator(createRewardConfigSchema),
  createRewardConfigHandler,
);

router.get(
  '/rewards/config',
  requirePermission('leaderboard/READ', ['ADMIN']),
  getRewardConfigHandler,
);

router.put(
  '/rewards/config/:id',
  requirePermission('leaderboard/UPDATE', ['ADMIN']),
  validator(updateRewardConfigSchema),
  updateRewardConfigHandler,
);

router.post(
  '/rewards/distribute-manual',
  requirePermission('leaderboard/UPDATE', ['ADMIN']),
  validator(manualDistributionSchema),
  manualDistributionHandler,
);

// Public Leaderboard Access
router.get('/:title', validator(listItemRequestSchema), getLeaderboardHandler);

export default router;
