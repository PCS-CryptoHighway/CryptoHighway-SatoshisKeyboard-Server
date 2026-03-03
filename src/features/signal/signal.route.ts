import { Router } from 'express';
import {
  applySignalHandler,
  createSignalHandler,
  getCurrentSignalHandler,
  getSignalCardsHandler,
  getSignalHistoryHandler,
} from './signal.controller';
import { validator } from '../../core/middlewares/validator';
import { createSignalRequestSchema, getSignalHistoryRequestSchema } from './signal.schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

router.post(
  '/',
  requirePermission('signal/CREATE', ['ADMIN']),
  validator(createSignalRequestSchema),
  createSignalHandler,
);
router.get('/current', getCurrentSignalHandler);
router.get('/history', validator(getSignalHistoryRequestSchema), getSignalHistoryHandler);
router.get('/cards', validator(getSignalHistoryRequestSchema), getSignalCardsHandler);
router.post('/apply', applySignalHandler);

export default router;

