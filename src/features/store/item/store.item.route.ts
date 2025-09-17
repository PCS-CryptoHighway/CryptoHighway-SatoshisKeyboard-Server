import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { createStoreItemRequestSchema } from './store.item.schema';
import { createStoreItemHandler } from './store.item.controller';
import './store.item.rule';

const router = Router();

router.post('/items', validator(createStoreItemRequestSchema), createStoreItemHandler);

export default router;
