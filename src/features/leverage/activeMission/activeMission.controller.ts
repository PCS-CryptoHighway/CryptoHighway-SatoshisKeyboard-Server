import { NextFunction, Response } from 'express';
import { addOrder, closeAllActiveMissions, closeActiveMission } from './activeMission.service';
import { AuthRequest } from '../../../core/types/request';
import { closeAllActiveMissionsSchema } from './activeMission.schema';
import { listItemRequestSchema } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { getPositions } from './activeMission.service';
import { ActiveMissionCloseReason } from '@prisma/client';
import { validate } from '../../../utils/validate';
import { DeploymentSource } from '@prisma/client';
import { harvestOpenProfits, previewHarvestOpenProfits } from './activeMission.service';

// Strip internal fields from ActiveMission responses
const INTERNAL_FIELDS = [
  'powerMultiplier',
  'deploymentIndex',
  'failureThreshold',
  'closePrice',
  'filledPrice',
] as const;

const sanitizeMission = <T extends Record<string, unknown>>(mission: T) => {
  const result = { ...mission } as Record<string, unknown>;
  // Map backend fields to iOS-expected field names
  result.entryPrice = String(result.deploymentIndex ?? '0');
  result.marginUsd = String(result.baseEnergy ?? '0');
  result.sizeUsd = String(result.energyP1x ?? result.baseEnergy ?? '0');
  result.pnlUsd = String(result.craftedP1x ?? '0');
  result.liquidationPrice = null;
  result.leverage = result.powerMultiplier;
  result.signalLocked = result.missionLocked;
  // Plan §57 — Apple-safe terminology remap (Plan §16.5 + §23.2). DB
  // enum ATTACK/REINFORCE → API LONG/SHORT.
  if (result.side === 'ATTACK') result.side = 'LONG';
  else if (result.side === 'REINFORCE') result.side = 'SHORT';
  // Strip internal fields
  for (const field of INTERNAL_FIELDS) {
    delete result[field];
  }
  return result;
};

const sanitizeMissions = <T extends Record<string, unknown>>(missions: T[]) =>
  missions.map(sanitizeMission);

export const closePositionHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: positionId } = req.params;
    const result = await closeActiveMission({
      positionId,
      userId,
      closeReason: ActiveMissionCloseReason.MANUAL,
    });
    if (!result) {
      throw new HttpError(404, 'Position not found', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    const warning =
      result.source === DeploymentSource.MISSION
        ? 'Sinyallerin dışında hareket ediyorsunuz. Bu oyun deneyimi size aittir.'
        : undefined;
    res.status(200).json({ data: sanitizeMission(result), ...(warning ? { warning } : {}) });
  } catch (error) {
    next(error);
  }
};

export const addOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: positionId } = req.params;
    const result = await addOrder(positionId, userId, {
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getPositionsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = listItemRequestSchema.parse({ query: req.query });
    const positions = await getPositions(query, userId);
    res.status(200).json({
      ...positions,
      data: sanitizeMissions(positions.data),
    });
  } catch (error) {
    next(error);
  }
};

export const closeAllActiveMissionsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = validate(closeAllActiveMissionsSchema, req.query);
    await closeAllActiveMissions(userId, query.side, DeploymentSource.MARKETPLACE);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const harvestProfitsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    await harvestOpenProfits(userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const harvestPreviewHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const uid = req.user?.uid;
    if (!uid) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const result = await previewHarvestOpenProfits(uid);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
