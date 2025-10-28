import { createLeaderboardConfigRequestSchema } from './leaderboard.config.schema';
import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { createLeaderboardConfigHandler } from './leaderboard.config.controller';

const router = Router();

router.post('/', validator(createLeaderboardConfigRequestSchema), createLeaderboardConfigHandler);

export default router;
