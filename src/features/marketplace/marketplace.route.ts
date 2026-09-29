// Marketplace V2 - Main Router
// Bu dosyayı app.ts'e import edip /marketplace path altında kullanın

import { Router } from 'express';
import orderRoutes from './deployment/market.deployment.route';
import tradeRoutes from './trade/market.trade.route';
import pairRoutes from './pair/trade.pair.route';
import kasaRoutes, { SK_COIN_KASA_BAYRAGI } from './coin-kasa.route';
import { skModulKapisi } from '../sk/sk.controller';

const router = Router();

// Mount sub-routes
router.use('/', orderRoutes); // /marketplace/deployments, /marketplace/market/*, /marketplace/snapshot/*
router.use('/trades', tradeRoutes); // /marketplace/trades, /marketplace/trades/me, /marketplace/trades/ohlc/:pairId
router.use('/pairs', pairRoutes); // /marketplace/pairs
// KASA (KARAR 27 a): coin rayının resmi giriş/çıkışı — bayrak kapalıyken 404 (SK kalıbı).
router.use('/coins/vault', skModulKapisi(SK_COIN_KASA_BAYRAGI), kasaRoutes); // /marketplace/coins/vault/trade · history

export default router;
