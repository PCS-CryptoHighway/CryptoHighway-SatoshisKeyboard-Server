import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { claimPassiveHarvest, previewPassiveHarvest } from './tycoon.service';

export const claimPassiveHarvestHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await claimPassiveHarvest(req.user!.uid);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * 👁 SALT-OKUR. Gövdesinde `res.json` DIŞINDA hiçbir yan etki yoktur ve olmamalıdır
 * — emsal `harvestPreviewHandler` (`activeMission.controller.ts`) da aynı biçimdedir.
 *
 * ⚠ Kimlik yalnız `req.user.uid`ten gelir: istemci hangi hesabın birikimini
 * göreceğini SEÇEMEZ (claim ucuyla birebir aynı kural).
 */
export const previewPassiveHarvestHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await previewPassiveHarvest(req.user!.uid);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};
