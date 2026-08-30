import { Router } from 'express';
import { listObjectHandler, buyObjectHandler, cancelObjectHandler } from './exchange.controller';

const router = Router();

router.post('/list', listObjectHandler);
router.post('/buy/:orderId', buyObjectHandler);
// 🔴 K-1 · BORÇ 3 — iptal yolu. Eskiden YOKTU; `status` yorumu `CANCELLED`
// diyordu ama ne fonksiyon ne rota vardı.
router.post('/cancel/:orderId', cancelObjectHandler);

export default router;
