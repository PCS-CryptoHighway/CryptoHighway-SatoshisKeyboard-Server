import { Router } from 'express';
import {
  createStoreProductHandler,
  getStoreProductsHandler,
  deleteStoreProductHandler,
  getStoreProductHandler,
  updateStoreProductHandler,
} from './store-product.controller';
import { validator } from '../../core/middlewares/validator';
import {
  createStoreProductRequestSchema,
  updateStoreProductRequestSchema,
} from './store-product.schema';

const router = Router();

router.post('/', validator(createStoreProductRequestSchema), createStoreProductHandler);
router.get('/', getStoreProductsHandler);
router.get('/:id', getStoreProductHandler);
router.put('/:id', validator(updateStoreProductRequestSchema), updateStoreProductHandler);
router.delete('/:id', deleteStoreProductHandler);

export default router;
