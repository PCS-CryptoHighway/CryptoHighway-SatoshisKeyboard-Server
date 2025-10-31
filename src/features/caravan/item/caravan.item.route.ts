import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createCaravanItemRequestSchema,
  updateCaravanItemRequestSchema,
} from './caravan.item.schema';
import {
  createCaravanItemHandler,
  deleteCaravanItemHandler,
  getActiveCaravanItemsHandler,
  getAllCaravanItemsHandler,
  getCaravanItemByIdHandler,
  updateCaravanItemHandler,
} from './caravan.item.controller';
import './caravan.item.rules';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

router.post('/', validator(createCaravanItemRequestSchema), createCaravanItemHandler);
router.get('/current', validator(listItemRequestSchema), getActiveCaravanItemsHandler);
router.put('/:id', validator(updateCaravanItemRequestSchema), updateCaravanItemHandler);
router.get('/:id', getCaravanItemByIdHandler);
router.delete('/:id', deleteCaravanItemHandler);
router.get('/', validator(listItemRequestSchema), getAllCaravanItemsHandler);

export default router;
