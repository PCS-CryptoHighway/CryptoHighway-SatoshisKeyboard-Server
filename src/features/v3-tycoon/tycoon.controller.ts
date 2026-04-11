import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { claimPassiveHarvest } from './tycoon.service';

export const claimPassiveHarvestHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await claimPassiveHarvest(req.user!.uid);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};
