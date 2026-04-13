import { Router } from 'express';
import { getDisclaimerHandler } from './disclaimer.controller';

const router = Router();

/**
 * @openapi
 * /app-disclaimer:
 *   get:
 *     summary: Get simulation disclaimers & currency config
 *     description: >
 *       Public endpoint. Returns disclaimer texts the client must display
 *       (first-launch modal, trading footer) and currency display settings.
 *     tags: [AppInfo]
 *     security: []
 *     responses:
 *       200:
 *         description: Disclaimer payload
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     firstLaunch:
 *                       type: object
 *                       properties:
 *                         title:
 *                           type: string
 *                           example: Simulation Notice
 *                         body:
 *                           type: string
 *                           example: CryptoHighway is a simulation game...
 *                     tradingFooter:
 *                       type: object
 *                       properties:
 *                         text:
 *                           type: string
 *                           example: Simulation — No real transactions are being executed
 *                     priceTag:
 *                       type: string
 *                       example: Simulated
 *                     currencySymbol:
 *                       type: string
 *                       example: $
 *                     currencyName:
 *                       type: string
 *                       example: Dollars
 */
router.get('/', getDisclaimerHandler);

export default router;
