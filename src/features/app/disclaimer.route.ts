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
 *                           example: Welcome to Laser Focus Again
 *                         body:
 *                           type: string
 *                           example: Laser Focus Again (LFA) is a simulated sci-fi focus-training game...
 *                         acceptLabel:
 *                           type: string
 *                           example: I Understand
 *                     tradingFooter:
 *                       type: object
 *                       properties:
 *                         text:
 *                           type: string
 *                           example: Simulated prices for gameplay only. No real transactions are executed. Price data powered by Binance.
 *                     priceTag:
 *                       type: string
 *                       example: Simulated
 *                     currencySymbol:
 *                       type: string
 *                       example: P1X
 *                     currencyName:
 *                       type: string
 *                       example: P1X
 */
router.get('/', getDisclaimerHandler);

export default router;
