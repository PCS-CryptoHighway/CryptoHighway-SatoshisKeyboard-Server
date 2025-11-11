import { Router } from 'express';
import { createP2PTradeRequestSchema } from './trade.schema';
import { validator } from '../../../core/middlewares/validator';
import { createP2PTradeHandler } from './trade.controller';

const router = Router();

router.post('/', validator(createP2PTradeRequestSchema), createP2PTradeHandler);

export default router;
