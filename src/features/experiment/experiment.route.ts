/**
 * Experiment route'ları — FAZ-0.
 *   GET  /experiments/assignments      → auth'lu kullanıcı: varyant atamaları
 *   PUT  /experiments/admin            → admin: deney + varyant upsert (DRAFT)
 *   POST /experiments/admin/:key/status → admin: RUNNING/STOPPED
 */

import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  getAssignmentsForUser,
  setExperimentStatus,
  upsertExperiment,
} from './experiment.service';

const router = Router();

const upsertSchema = z.object({
  key: z.string().min(1).max(64),
  variants: z
    .array(z.object({ key: z.string().min(1).max(32), weight: z.number().int().min(0).max(100) }))
    .min(1)
    .max(8),
});

const statusSchema = z.object({ status: z.enum(['RUNNING', 'STOPPED']) });

router.get('/assignments', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getAssignmentsForUser(userId) });
  } catch (error) {
    next(error);
  }
});

router.put('/admin', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({ data: await upsertExperiment(upsertSchema.parse(req.body)) });
  } catch (error) {
    next(error);
  }
});

router.post('/admin/:key/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status } = statusSchema.parse(req.body);
    res.status(200).json({ data: await setExperimentStatus(req.params.key, status) });
  } catch (error) {
    next(error);
  }
});

export default router;
