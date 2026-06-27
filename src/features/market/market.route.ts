import { Router } from 'express';
import {
  getPricesHandler,
  getChartHandler,
  getTickersHandler,
  getCoinInfoHandler,
} from './market.controller';

const router = Router();

// GET /market/prices — anlık fiyatlar
router.get('/prices', getPricesHandler);

// GET /market/chart?symbol=BTC&interval=1D — fiyat grafiği
router.get('/chart', getChartHandler);

// GET /market/tickers — 24h stats
router.get('/tickers', getTickersHandler);

// GET /market/coins/:symbol — coin bilgisi
router.get('/coins/:symbol', getCoinInfoHandler);

export default router;
