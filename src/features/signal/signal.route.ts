import { Router } from 'express';
import {
  applySignalHandler,
  createSignalHandler,
  getCurrentSignalHandler,
  getSignalPositionsHandler,
} from './signal.controller';
import { validator } from '../../core/middlewares/validator';
import { createSignalRequestSchema } from './signal.schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

router.post(
  '/',
  requirePermission('signal/CREATE', ['ADMIN']),
  validator(createSignalRequestSchema),
  createSignalHandler,
);
router.get('/current', getCurrentSignalHandler);
router.post('/apply', applySignalHandler);
router.get('/positions', getSignalPositionsHandler);

export default router;
