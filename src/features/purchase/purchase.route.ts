import { Router } from 'express';
import { createPurchaseRequestSchema } from './purchase.schema';
import { validator } from '../../core/middlewares/validator';
import { purchaseHandler } from './purchase.controller';
const router = Router();

router.post('/', validator(createPurchaseRequestSchema), purchaseHandler);

export default router;
