import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { addOrderRequestSchema } from './position.schema';
import { addOrderHandler, closePositionHandler, getPositionsHandler } from './position.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

//TODO: TESTLER YAZILACAK

router.put('/:id', validator(addOrderRequestSchema), addOrderHandler);
router.post('/:id/close', closePositionHandler);
router.get('/', validator(listItemRequestSchema), getPositionsHandler);

export default router;
