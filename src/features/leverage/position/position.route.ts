import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { createPositionRequestSchema } from './position.schema';
import { createPositionHandler } from './position.controller';

const router = Router();

router.post('/', validator(createPositionRequestSchema), createPositionHandler);

export default router;
