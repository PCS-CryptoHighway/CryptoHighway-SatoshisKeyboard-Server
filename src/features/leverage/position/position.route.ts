import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { addOrderRequestSchema, closeAllPositionsSchema } from './position.schema';
import {
  addOrderHandler,
  closeAllPositionsHandler,
  closePositionHandler,
  getPositionsHandler,
} from './position.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

//TODO: TESTLER YAZILACAK

router.put('/:id', validator(addOrderRequestSchema), addOrderHandler);
router.post('/:id/close', closePositionHandler);
router.get('/', validator(listItemRequestSchema), getPositionsHandler);
router.delete('/close-all', closeAllPositionsHandler);

export default router;
