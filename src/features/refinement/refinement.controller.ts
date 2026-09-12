import { NextFunction, Response } from 'express';
import {
  refineItem,
  getRefinementPreview,
  getRefinementBlueprints,
  getRefinableInventory,
  getSacrificeCandidates,
  getScrollInventory,
  checkRefineMaster,
  getProvingLedger,
} from './refinement.service';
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

/**
 * SINANMA DEFTERİ — oyuncunun KENDİ denemeleri.
 *
 * ⚠ `userId` GÖVDEDEN/QUERY'DEN DEĞİL, TOKEN'DAN. Defter bir kanıt belgesidir;
 *   başkasının defterini okutan bir parametre, kanıtı kopyalanabilir yapardı.
 */
export const getProvingLedgerHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    const result = await getProvingLedger(userId);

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

/**
 * GET /refinement/refinable-items
 * User'ın itemCode'u ITEM_BLUEPRINTS'te olan ve quantity > 0 olan
 * UserItem'ları döner. iOS Reforge page item picker source-of-truth.
 */
export const getRefinableInventoryHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const result = await getRefinableInventory(userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /refinement/sacrifice-candidates/:userItemId
 * Verilen target için backend kurallarına uyan sacrifice adayları.
 */
export const getSacrificeCandidatesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { userItemId } = req.params;
    const result = await getSacrificeCandidates(userId, userItemId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /refinement/scrolls
 * { copyScrolls, boostScrolls } — clamp + display için.
 */
export const getScrollInventoryHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const result = await getScrollInventory(userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /refinement/refine-master-check/:userItemId
 * Pre-submit gate check — RefineMaster level >= target level mi?
 */
export const refineMasterCheckHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { userItemId } = req.params;
    const result = await checkRefineMaster(userId, userItemId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
