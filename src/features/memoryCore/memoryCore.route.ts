import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  setMemoryCoreModeRequestSchema,
  setDistributionRequestSchema,
  poolTransferRequestSchema,
  setStrategyModeRequestSchema,
} from './memoryCore.schema';
import {
  setMemoryCoreModeHandler,
  setDistributionHandler,
  poolTransferHandler,
  setStrategyModeHandler,
} from './memoryCore.controller';

const router = Router();

// Pool System
/**
 * @openapi
 * /memoryCores/mode:
 *   patch:
 *     summary: Cüzdan modunu ayarla
 *     tags: [MemoryCore]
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
router.patch('/mode', validator(setMemoryCoreModeRequestSchema), setMemoryCoreModeHandler);

/**
 * @openapi
 * /memoryCores/distribution:
 *   put:
 *     summary: Dağıtım konfigürasyonu ayarla
 *     tags: [MemoryCore]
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
 * /memoryCores/pool-transfer:
 *   post:
 *     summary: Havuzlar arası transfer
 *     tags: [MemoryCore]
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
 * /memoryCores/strategy-mode:
 *   patch:
 *     summary: Barbell Strategy toggle
 *     description: |
 *       BARBELL (ON) = Manual trading enabled with 10% risk cap.
 *       MISSION_FOLLOW (OFF) = Manual trading disabled, auto-closes open market positions.
 *     tags: [MemoryCore]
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
 *                 enum: [BARBELL, MISSION_FOLLOW]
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
