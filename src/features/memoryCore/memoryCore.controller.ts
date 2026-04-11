import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import {
  setMemoryCoreMode,
  setDistribution,
  transferBetweenPools,
  setStrategyMode,
} from './memoryCore.service';
import prisma from '../../core/config/db';
import { MemoryCoreMode, MemoryCoreDistributionType } from '@prisma/client';

export const setMemoryCoreModeHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { mode, distributionType } = req.body;
    const result = await setMemoryCoreMode(
      req.user!.uid,
      mode as MemoryCoreMode,
      distributionType as MemoryCoreDistributionType | undefined,
    );
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const setDistributionHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { distributions } = req.body;
    const result = await setDistribution(req.user!.uid, distributions);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const poolTransferHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { amount, fromPool, toPool } = req.body;
    const result = await prisma.$transaction(async tx => {
      return transferBetweenPools(tx, {
        userId: req.user!.uid,
        amount,
        fromPool,
        toPool,
      });
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * Sets the memoryCore strategy mode (Barbell Toggle).
 * BARBELL = manual trading enabled with 10% risk cap.
 * MISSION_FOLLOW = manual trading disabled, signals only.
 */
export const setStrategyModeHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { mode } = req.body;
    const result = await setStrategyMode(req.user!.uid, mode);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
