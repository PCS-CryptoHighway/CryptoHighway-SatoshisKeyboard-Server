import { Router } from 'express';
import {
  createOrderHandler,
  getOrdersHandler,
  closeOrderHandler,
  editOrderHandler,
} from './order.controller';
import { validator } from '../../../core/middlewares/validator';
import { createOrderRequestSchema, editOrderRequestSchema } from './order.schema';

const router = Router();

//TODO: TESTLER YAZILACAK

router.post('/', validator(createOrderRequestSchema), createOrderHandler);
router.get('/', getOrdersHandler);
router.post('/:id/close', closeOrderHandler);
router.put('/:id', validator(editOrderRequestSchema), editOrderHandler);

export default router;
