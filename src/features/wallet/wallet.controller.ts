import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import {
  createSolanaChallenge,
  linkSolanaWallet,
  setWalletMode,
  setDistribution,
  transferBetweenPools,
  setStrategyMode,
} from './wallet.service';
import prisma from '../../core/config/db';
import { WalletMode, WalletDistributionType } from '@prisma/client';

export const createSolanaChallengeHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { publicKey } = req.body;
    const challenge = await createSolanaChallenge({
      userId: req.user!.uid,
      publicKey,
    });
    res.status(201).json({ data: challenge });
  } catch (error) {
    next(error);
  }
};

export const linkSolanaWalletHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { publicKey, signature, challengeId, provider } = req.body;
    const result = await linkSolanaWallet({
      userId: req.user!.uid,
      publicKey,
      signature,
      challengeId,
      provider,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const setWalletModeHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { mode, distributionType } = req.body;
    const result = await setWalletMode(
      req.user!.uid,
      mode as WalletMode,
      distributionType as WalletDistributionType | undefined,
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
 * Sets the wallet strategy mode (Barbell Toggle).
 * BARBELL = manual trading enabled with 10% risk cap.
 * SIGNAL_FOLLOW = manual trading disabled, signals only.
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
