import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { createCaravanItemRequestSchema } from './caravan.rotation.schema';
import { createCaravanItemHandler } from './caravan.rotation.controller';
import './caravan.rotation.rules';

const router = Router();

router.post('/', validator(createCaravanItemRequestSchema), createCaravanItemHandler);

export default router;
