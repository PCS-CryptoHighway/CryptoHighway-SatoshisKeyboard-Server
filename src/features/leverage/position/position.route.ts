import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { addOrderRequestSchema, closeAllPositionsSchema } from './position.schema';
import {
  addOrderHandler,
  closeAllPositionsHandler,
  closePositionHandler,
  getPositionsHandler,
  harvestProfitsHandler,
  harvestPreviewHandler,
} from './position.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

//TODO: TESTLER YAZILACAK

router.put('/:id', validator(addOrderRequestSchema), addOrderHandler);
router.post('/:id/close', closePositionHandler);
router.get('/', validator(listItemRequestSchema), getPositionsHandler);
router.delete('/close-all', closeAllPositionsHandler);
router.post('/harvest-profits', harvestProfitsHandler);
router.get('/harvest-profits/preview', harvestPreviewHandler);
export default router;
