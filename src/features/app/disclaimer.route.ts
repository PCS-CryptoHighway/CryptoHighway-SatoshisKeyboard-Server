import { Router } from 'express';
import { getDisclaimerHandler } from './disclaimer.controller';

const router = Router();

/**
 * @openapi
 * /app-disclaimer:
 *   get:
 *     summary: Get Live Data · Virtual $ disclaimers & currency config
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
 *                           example: Live Data · Virtual $
 *                         body:
 *                           type: string
 *                           example: This is a practice environment. All positions and balances are virtual...
 *                         acceptLabel:
 *                           type: string
 *                           example: I Understand
 *                     tradingFooter:
 *                       type: object
 *                       properties:
 *                         text:
 *                           type: string
 *                           example: Live prices, virtual money — for gameplay only. No real transactions are executed. Price data via public market data feeds (e.g. Binance).
 *                     priceTag:
 *                       type: string
 *                       example: Live Data · Virtual $
 *                     currencySymbol:
 *                       type: string
 *                       example: P1X
 *                     currencyName:
 *                       type: string
 *                       example: P1X
 */
router.get('/', getDisclaimerHandler);

export default router;
