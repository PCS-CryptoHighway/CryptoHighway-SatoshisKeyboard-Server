import { Router } from 'express';
import {
  getPnlStatsHandler,
  getUnifiedPnlStatsHandler,
  triggerPortfolioSnapshotHandler,
} from './pnl.controller';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

router.get('/stats', getPnlStatsHandler);
router.get('/analysis', getUnifiedPnlStatsHandler);
router.post(
  '/snapshot',
  requirePermission('pnl/SNAPSHOT', ['ADMIN']),
  triggerPortfolioSnapshotHandler,
);

export default router;
