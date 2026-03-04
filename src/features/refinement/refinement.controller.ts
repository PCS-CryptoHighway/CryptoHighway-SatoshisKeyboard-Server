import { NextFunction, Response } from 'express';
import { refineItem, getRefinementPreview, getRefinementBlueprints } from './refinement.service';
import { RefineItemDto } from './refinement.schema';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';

/** Attempt to refine an item. */
export const refineItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    const payload = req.body as RefineItemDto;
    const result = await refineItem(userId, payload);

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/** Get preview for next refinement level */
export const getPreviewHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    const { userItemId } = req.params;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    const result = await getRefinementPreview(userId, userItemId);

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/** Get all blueprints for items */
export const getBlueprintsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = getRefinementBlueprints();

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
