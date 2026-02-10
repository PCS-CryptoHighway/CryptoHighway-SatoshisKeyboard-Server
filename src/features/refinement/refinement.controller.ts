import { NextFunction, Response } from 'express';
import { refineItem } from './refinement.service';
import { RefineItemDto } from './refinement.schema';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';

/** Attempt to refine an item. */
export const refineItemHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    // Validation is handled by middleware
    const payload = req.body as RefineItemDto;

    const result = await refineItem(userId, payload);

    res.status(200).json({
      status: 'success',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
