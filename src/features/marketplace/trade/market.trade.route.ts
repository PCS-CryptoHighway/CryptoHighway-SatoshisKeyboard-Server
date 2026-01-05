import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  listMarketTradesHandler,
  listUserTradesHandler,
  getOHLCDataHandler,
} from './market.trade.controller';
import { listItemRequestSchema, idParamSchema } from '../../../core/types/schema';

const router = Router();

// Public trade history
router.get('/', validator(listItemRequestSchema), listMarketTradesHandler);

// User's own trade history
router.get('/me', validator(listItemRequestSchema), listUserTradesHandler);

// OHLC chart data
router.get('/ohlc/:pairId', validator(idParamSchema), getOHLCDataHandler);

export default router;
