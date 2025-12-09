import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { createUiLogRequestSchema } from './ui-log.schema';
import { createUiLogHandler } from './ui-log.controller';

const router = Router();

router.post('/error', validator(createUiLogRequestSchema), createUiLogHandler);

export default router;
