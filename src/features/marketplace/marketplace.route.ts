// Marketplace V2 - Main Router
// Bu dosyayı app.ts'e import edip /marketplace path altında kullanın

import { Router } from 'express';
import orderRoutes from './deployment/market.deployment.route';
import tradeRoutes from './trade/market.trade.route';
import pairRoutes from './pair/trade.pair.route';

const router = Router();

// Mount sub-routes
router.use('/', orderRoutes); // /marketplace/deployments, /marketplace/market/*, /marketplace/snapshot/*
router.use('/trades', tradeRoutes); // /marketplace/trades, /marketplace/trades/me, /marketplace/trades/ohlc/:pairId
router.use('/pairs', pairRoutes); // /marketplace/pairs

export default router;
