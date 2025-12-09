import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { listUiLogQuerySchema } from './ui-log.schema';
import { listUiLogsHandler } from './ui-log.controller';

const router = Router();

router.get('/error', validator(listUiLogQuerySchema), listUiLogsHandler);

export default router;

