import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { getBadgeSlot, getAllBadgeSlots, selectBadgePassive } from './badge.service';

/** GET /v3/badges — Tüm 3 slot'un badge durumu */
export const getAllBadgeSlotsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await getAllBadgeSlots(req.user!.uid);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

/** GET /v3/badges/:slot — Tek slot'un badge durumu */
export const getBadgeSlotHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const slot = parseInt(req.params.slot, 10);
    const result = await getBadgeSlot(req.user!.uid, slot);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

/** POST /v3/badges/:slot/passive — Pasif seçimi */
export const selectBadgePassiveHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const slot = parseInt(req.params.slot, 10);
    const { itemCode } = req.body;
    const result = await selectBadgePassive(req.user!.uid, slot, itemCode);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};
