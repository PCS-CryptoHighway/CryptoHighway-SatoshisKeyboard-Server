import { Router } from 'express';
import { getUserLeaderboardStatisticsHandler } from './statistics.controller';

const router = Router();

// GET /statistics/leaderboard/:title - Kullanıcının leaderboard istatistikleri
router.get('/:userId/:title', getUserLeaderboardStatisticsHandler);

export default router;
