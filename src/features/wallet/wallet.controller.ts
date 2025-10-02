import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { createSolanaChallenge, linkSolanaWallet } from './wallet.service';

export const createSolanaChallengeHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { publicKey } = req.body;
    const command = {
      userId: req.user?.uid,
      publicKey,
    };
    const challenge = await createSolanaChallenge(command);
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
    const command = {
      userId: req.user?.uid,
      publicKey,
      signature,
      challengeId,
      provider,
    };
    const result = await linkSolanaWallet(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
