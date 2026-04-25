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

/**
 * Get preview for next refinement level.
 *
 * Optional query params (Plan §35 — Apple gambling defense):
 *   ?boostCount=0..5         — number of Boost Scrolls the player intends to use
 *   ?equalSacrifice=true|false — whether they will commit an equal-level sacrifice
 *
 * Without these params the response still returns the legal scenario
 * fields (equalBonus=0, boostBonus=0, effectiveChance=baseChance), so
 * old clients see no behavior change.
 */
export const getPreviewHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    const { userItemId } = req.params;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    const boostCountRaw = req.query.boostCount;
    const equalSacrificeRaw = req.query.equalSacrifice;
    const boostCount =
      boostCountRaw !== undefined && !Number.isNaN(Number(boostCountRaw))
        ? Number(boostCountRaw)
        : undefined;
    const equalSacrifice =
      equalSacrificeRaw === 'true' || equalSacrificeRaw === '1'
        ? true
        : equalSacrificeRaw === 'false' || equalSacrificeRaw === '0'
          ? false
          : undefined;

    const result = await getRefinementPreview(userId, userItemId, { boostCount, equalSacrifice });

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
