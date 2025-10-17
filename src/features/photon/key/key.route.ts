import { Router } from 'express';
import { createApiKeyHandler } from './key.controller';
import { createApiKeyRequestSchema } from './key.schema';
import { validator } from '../../../core/middlewares/validator';

const router = Router();

router.post('/', validator(createApiKeyRequestSchema), createApiKeyHandler);

export default router;
