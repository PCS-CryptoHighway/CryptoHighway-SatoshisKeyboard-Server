import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { addOrderRequestSchema, createPositionRequestSchema } from './position.schema';
import {
  addOrderHandler,
  closePositionHandler,
  createPositionHandler,
  getPositionsHandler,
} from './position.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

router.post('/', validator(createPositionRequestSchema), createPositionHandler);
router.put('/:id', validator(addOrderRequestSchema), addOrderHandler);
router.post('/:id/close', closePositionHandler);
router.get('/', validator(listItemRequestSchema), getPositionsHandler);

export default router;
