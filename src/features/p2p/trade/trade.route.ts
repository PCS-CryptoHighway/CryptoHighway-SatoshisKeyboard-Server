import { Router } from 'express';
import { createP2PTradeRequestSchema } from './trade.schema';
import { validator } from '../../../core/middlewares/validator';
import { createP2PTradeHandler, listP2PTradesHandler } from './trade.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

router.post(
  '/',
  requirePermission('trade/CREATE', ['USER']),
  validator(createP2PTradeRequestSchema),
  createP2PTradeHandler,
);
router.get('/', requirePermission('trade/READ', ['USER', 'ADMIN']), listP2PTradesHandler);

export default router;
