import {
  createLeaderboardConfigRequestSchema,
  updateLeaderboardConfigRequestSchema,
} from './leaderboard.config.schema';
import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createLeaderboardConfigHandler,
  deleteLeaderboardConfigHandler,
  findAllHandler,
  findByNameHandler,
  updateLeaderboardConfigHandler,
} from './leaderboard.config.controller';

const router = Router();

router.post('/', validator(createLeaderboardConfigRequestSchema), createLeaderboardConfigHandler);
router.post(
  '/:name',
  validator(updateLeaderboardConfigRequestSchema),
  updateLeaderboardConfigHandler,
);
router.delete('/:name', deleteLeaderboardConfigHandler);
router.get('/:name', findByNameHandler);
router.get('/', findAllHandler);

export default router;
