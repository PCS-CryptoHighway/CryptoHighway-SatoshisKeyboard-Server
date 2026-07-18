import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { claimDaily, getDailyHome } from './daily-return.service';

/** GET /daily-return/home — aggregate; flag kapalıyken available:false. */
export const getHomeHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getDailyHome(userId) });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /daily-return/claim — body'siz; istemciden tarih/tz/saat ASLA alınmaz
 * (body'ye eklenen alanlar yok sayılır — gün sınırı yalnız server UTC).
 */
export const postClaimHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await claimDaily(userId) });
  } catch (error) {
    next(error);
  }
};
