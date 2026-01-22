import { Router, Request, Response, NextFunction } from 'express';
import { getUserCount } from '../user/user.service';

const router = Router();

const EARLY_BIRD_LIMIT = 10000;

/**
 * GET /stats/user-count
 * Public endpoint - İlk 10.000 kullanıcı için sayaç
 * Response: { count: number, limit: number, remaining: number }
 */
router.get('/user-count', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await getUserCount();
    const remaining = Math.max(0, EARLY_BIRD_LIMIT - count);

    res.status(200).json({
      data: {
        count,
        limit: EARLY_BIRD_LIMIT,
        remaining,
        isEarlyBirdActive: remaining > 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
