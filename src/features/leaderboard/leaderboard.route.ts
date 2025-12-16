import { Router } from 'express';
import { getLeaderboardHandler } from './leaderboard.controller';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

router.get('/:title', validator(listItemRequestSchema), getLeaderboardHandler);

export default router;
