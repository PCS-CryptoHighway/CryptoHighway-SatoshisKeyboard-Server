import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { createSolanaChallengeRequestSchema, linkSolanaWalletRequestSchema } from './wallet.schema';
import { createSolanaChallengeHandler, linkSolanaWalletHandler } from './wallet.controller';

const router = Router();

router.post(
  '/solana/challenge',
  validator(createSolanaChallengeRequestSchema),
  createSolanaChallengeHandler,
);

router.post('/solana/link', validator(linkSolanaWalletRequestSchema), linkSolanaWalletHandler);

export default router;
