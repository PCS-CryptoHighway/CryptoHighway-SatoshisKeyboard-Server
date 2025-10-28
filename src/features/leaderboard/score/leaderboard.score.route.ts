import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import { listLeaderboardScoreHandler } from './leaderboard.score.controller';
import { Router } from 'express';

const router = Router();

router.get('/', validator(listItemRequestSchema), listLeaderboardScoreHandler);

export default router;
