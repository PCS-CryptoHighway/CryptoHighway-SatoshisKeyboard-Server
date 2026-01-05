import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createMarketOrderRequestSchema,
  cancelMarketOrderRequestSchema,
  getMarketQuoteRequestSchema,
  marketBuyRequestSchema,
  marketSellRequestSchema,
} from './market.order.schema';
import {
  createMarketOrderHandler,
  cancelMarketOrderHandler,
  marketBuyHandler,
  marketSellHandler,
  getMarketQuoteHandler,
  getMarketSnapshotHandler,
  listUserOrdersHandler,
} from './market.order.controller';
import { listItemRequestSchema, idParamSchema } from '../../../core/types/schema';

const router = Router();

// Orders
router.post('/orders', validator(createMarketOrderRequestSchema), createMarketOrderHandler);
router.get('/orders', validator(listItemRequestSchema), listUserOrdersHandler);
router.delete('/orders/:id', validator(cancelMarketOrderRequestSchema), cancelMarketOrderHandler);

// Market (instant buy/sell)
router.post('/market/buy', validator(marketBuyRequestSchema), marketBuyHandler);
router.post('/market/sell', validator(marketSellRequestSchema), marketSellHandler);
router.get('/market/quote', validator(getMarketQuoteRequestSchema), getMarketQuoteHandler);

// Snapshot (UI polling)
router.get('/snapshot/:pairId', validator(idParamSchema), getMarketSnapshotHandler);

export default router;
