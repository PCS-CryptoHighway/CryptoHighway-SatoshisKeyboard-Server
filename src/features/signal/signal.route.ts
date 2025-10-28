import { Router } from 'express';
import { createSignalHandler, getCurrentSignalHandler } from './signal.controller';
import { validator } from '../../core/middlewares/validator';
import { createSignalRequestSchema } from './signal.schema';

const router = Router();

router.post('/', validator(createSignalRequestSchema), createSignalHandler);
router.get('/current', getCurrentSignalHandler);

export default router;
