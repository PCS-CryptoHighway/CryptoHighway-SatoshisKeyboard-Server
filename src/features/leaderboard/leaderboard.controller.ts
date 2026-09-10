import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { getLeaderboard } from './leaderboard.service';
import { listItemRequestSchema } from '../../core/types/schema';
import { appBuildFromUserAgent } from './olu-slug';

export const getLeaderboardHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { title } = req.params;
    const query = listItemRequestSchema.parse({ query: req.query });
    // 1.11 — ölü slug ölçümü: build, URLSession varsayılan User-Agent'ından
    // (`CryptoHighway/<build> CFNetwork/…`); ayrıştırılamazsa null. Ham UA
    // servise GEÇMEZ, loglanmaz.
    const result = await getLeaderboard(title, query, {
      appBuild: appBuildFromUserAgent(req.get('user-agent')),
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};
