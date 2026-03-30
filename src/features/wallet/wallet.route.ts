import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  createSolanaChallengeRequestSchema,
  linkSolanaWalletRequestSchema,
  setWalletModeRequestSchema,
  setDistributionRequestSchema,
  poolTransferRequestSchema,
  setStrategyModeRequestSchema,
} from './wallet.schema';
import {
  createSolanaChallengeHandler,
  linkSolanaWalletHandler,
  setWalletModeHandler,
  setDistributionHandler,
  poolTransferHandler,
  setStrategyModeHandler,
} from './wallet.controller';

const router = Router();

// Solana Wallet
/**
 * @openapi
 * /wallets/solana/challenge:
 *   post:
 *     summary: Solana cüzdan doğrulama mesajı oluştur
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [walletAddress]
 *             properties:
 *               walletAddress:
 *                 type: string
 *     responses:
 *       200:
 *         description: Doğrulama mesajı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     message:
 *                       type: string
 *                     nonce:
 *                       type: string
 */
router.post(
  '/solana/challenge',
  validator(createSolanaChallengeRequestSchema),
  createSolanaChallengeHandler,
);

/**
 * @openapi
 * /wallets/solana/link:
 *   post:
 *     summary: Solana cüzdanı hesaba bağla
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [walletAddress, signature]
 *             properties:
 *               walletAddress:
 *                 type: string
 *               signature:
 *                 type: string
 *     responses:
 *       200:
 *         description: Cüzdan bağlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/solana/link', validator(linkSolanaWalletRequestSchema), linkSolanaWalletHandler);

// Pool System
/**
 * @openapi
 * /wallets/mode:
 *   patch:
 *     summary: Cüzdan modunu ayarla
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [mode]
 *             properties:
 *               mode:
 *                 type: string
 *                 enum: [pool, direct]
 *     responses:
 *       200:
 *         description: Mod güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.patch('/mode', validator(setWalletModeRequestSchema), setWalletModeHandler);

/**
 * @openapi
 * /wallets/distribution:
 *   put:
 *     summary: Dağıtım konfigürasyonu ayarla
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               distributions:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       200:
 *         description: Dağıtım güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/distribution', validator(setDistributionRequestSchema), setDistributionHandler);

/**
 * @openapi
 * /wallets/pool-transfer:
 *   post:
 *     summary: Havuzlar arası transfer
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fromPool, toPool, amount]
 *             properties:
 *               fromPool:
 *                 type: string
 *               toPool:
 *                 type: string
 *               amount:
 *                 type: number
 *     responses:
 *       200:
 *         description: Transfer tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/pool-transfer', validator(poolTransferRequestSchema), poolTransferHandler);

// Strategy Mode (Barbell Toggle)
/**
 * @openapi
 * /wallets/strategy-mode:
 *   patch:
 *     summary: Barbell Strategy toggle
 *     description: |
 *       BARBELL (ON) = Manual trading enabled with 10% risk cap.
 *       SIGNAL_FOLLOW (OFF) = Manual trading disabled, auto-closes open market positions.
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [mode]
 *             properties:
 *               mode:
 *                 type: string
 *                 enum: [BARBELL, SIGNAL_FOLLOW]
 *     responses:
 *       200:
 *         description: Strategy mode updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.patch('/strategy-mode', validator(setStrategyModeRequestSchema), setStrategyModeHandler);

export default router;
