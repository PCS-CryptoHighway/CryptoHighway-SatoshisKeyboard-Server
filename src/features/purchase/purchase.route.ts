import { Router } from 'express';
import { createPurchaseRequestSchema } from './purchase.schema';
import { validator } from '../../core/middlewares/validator';
import { getAllPurchasesHandler, purchaseHandler } from './purchase.controller';
import { listItemRequestSchema } from '../../core/types/schema';
const router = Router();

router.post('/', validator(createPurchaseRequestSchema), purchaseHandler);
router.get('/', validator(listItemRequestSchema), getAllPurchasesHandler);

export default router;
