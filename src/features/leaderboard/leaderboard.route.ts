import { Router } from 'express';
import { getLeaderboardHandler, getUserLeaderboardSummaryHandler } from './leaderboard.controller';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

router.get('/:title', validator(listItemRequestSchema), getLeaderboardHandler);
router.get('/:title/me', getUserLeaderboardSummaryHandler);

export default router;
