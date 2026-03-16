import { Router } from 'express';
import {
  getPnlStatsHandler,
  getUnifiedPnlStatsHandler,
  triggerPortfolioSnapshotHandler,
} from './pnl.controller';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /pnl/stats:
 *   get:
 *     summary: PnL istatistikleri
 *     tags: [PnL]
 *     responses:
 *       200:
 *         description: PnL istatistikleri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/stats', getPnlStatsHandler);

/**
 * @openapi
 * /pnl/analysis:
 *   get:
 *     summary: Birleşik PnL analizi
 *     tags: [PnL]
 *     responses:
 *       200:
 *         description: PnL analizi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/analysis', getUnifiedPnlStatsHandler);

/**
 * @openapi
 * /pnl/snapshot:
 *   post:
 *     summary: Portföy anlık görüntüsü tetikle (Admin)
 *     tags: [PnL]
 *     responses:
 *       200:
 *         description: Anlık görüntü oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/snapshot',
  requirePermission('pnl/SNAPSHOT', ['ADMIN']),
  triggerPortfolioSnapshotHandler,
);

export default router;
