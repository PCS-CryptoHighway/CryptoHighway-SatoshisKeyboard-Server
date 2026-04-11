import { Router } from 'express';
import { listObjectHandler, buyObjectHandler } from './exchange.controller';

const router = Router();

router.post('/list', listObjectHandler);
router.post('/buy/:orderId', buyObjectHandler);

export default router;
