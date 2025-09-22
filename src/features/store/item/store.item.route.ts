import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createStoreItemRequestSchema,
  deleteStoreItemRequestSchema,
  getStoreItemRequestSchema,
  purchaseStoreItemRequestSchema,
  bidStoreItemRequestSchema,
} from './store.item.schema';
import {
  createStoreItemHandler,
  deleteStoreItemHandler,
  getStoreItemHandler,
  listStoreItemsHandler,
  purchaseStoreItemHandler,
  bidStoreItemHandler,
} from './store.item.controller';
import './store.item.rule';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

router.post('/items', validator(createStoreItemRequestSchema), createStoreItemHandler);
router.get('/items/:id', validator(getStoreItemRequestSchema), getStoreItemHandler);
router.delete('/items/:id', validator(deleteStoreItemRequestSchema), deleteStoreItemHandler);
router.get('/items', validator(listItemRequestSchema), listStoreItemsHandler);
router.post(
  '/items/:id/purchase',
  validator(purchaseStoreItemRequestSchema),
  purchaseStoreItemHandler,
);
router.post('/items/:id/bid', validator(bidStoreItemRequestSchema), bidStoreItemHandler);

export default router;
