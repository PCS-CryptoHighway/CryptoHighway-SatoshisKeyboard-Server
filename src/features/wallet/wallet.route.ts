import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  createSolanaChallengeRequestSchema,
  linkSolanaWalletRequestSchema,
  setWalletModeRequestSchema,
  setDistributionRequestSchema,
  poolTransferRequestSchema,
} from './wallet.schema';
import {
  createSolanaChallengeHandler,
  linkSolanaWalletHandler,
  setWalletModeHandler,
  setDistributionHandler,
  poolTransferHandler,
} from './wallet.controller';

const router = Router();

// Solana Wallet
router.post(
  '/solana/challenge',
  validator(createSolanaChallengeRequestSchema),
  createSolanaChallengeHandler,
);
router.post('/solana/link', validator(linkSolanaWalletRequestSchema), linkSolanaWalletHandler);

// Pool System
router.patch('/mode', validator(setWalletModeRequestSchema), setWalletModeHandler);
router.put('/distribution', validator(setDistributionRequestSchema), setDistributionHandler);
router.post('/pool-transfer', validator(poolTransferRequestSchema), poolTransferHandler);

export default router;
