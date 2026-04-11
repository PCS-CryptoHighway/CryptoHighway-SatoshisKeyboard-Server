import { Router } from 'express';
import { webhookV2 } from './apple.controller';

const router = Router();

router.post('/webhook', webhookV2);

export default router;
