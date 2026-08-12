/**
 * Analytics ingest — FAZ-0. İLK-PARTİ analytics: üçüncü-parti SDK yok
 * (legal sayfası taahhüdü korunur), veri kendi DB'mizde kalır.
 *
 *   POST /analytics/events  → auth'lu, batch ≤50, kendi rate-limit'i.
 *
 * Event adları snake_case; çekirdek taksonomi: app_open, screen_view,
 * lfa_session_start, lfa_session_end, trade_submit, trade_filled,
 * purchase_success, purchase_fail, login, signup, tutorial_step.
 * İstemci userId GÖNDEREMEZ — req.user.uid'den yazılır (spoof edilemez).
 */

import { Router, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import { analyticsQueue } from './analytics.queue';

const router = Router();

const eventSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_]*$/, 'event name must be snake_case'),
  props: z.record(z.unknown()).optional(),
  sessionId: z.string().max(64).optional(),
  // N-17 — kurulum kimliği; oran hesabının ön koşulu (bkz. Prisma yorumu).
  installId: z.string().max(64).optional(),
  clientTs: z.number().int().positive().optional(),
});

const batchSchema = z.object({
  platform: z.enum(['ios', 'rn', 'server']).optional(),
  appVersion: z.string().max(32).optional(),
  events: z.array(eventSchema).min(1).max(50),
});

// Ingest'e özel limit: kullanıcı başına dakikada 30 batch (30×50 event tavanı).
const ingestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 10000 : 30,
  keyGenerator: req => (req as AuthRequest).user?.uid ?? req.ip ?? 'anon',
});

router.post(
  '/events',
  ingestLimiter,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.uid;
      if (!userId) throw new HttpError(401, 'Unauthorized');
      const batch = batchSchema.parse(req.body);

      await analyticsQueue.add('batch', {
        events: batch.events.map(e => ({
          userId,
          name: e.name,
          props: e.props,
          sessionId: e.sessionId,
          installId: e.installId,
          platform: batch.platform ?? 'ios',
          appVersion: batch.appVersion,
          clientTs: e.clientTs,
        })),
      });

      res.status(202).json({ accepted: batch.events.length });
    } catch (error) {
      if (error instanceof z.ZodError) {
        logger.warn('analytics.ingest.invalid', { issues: error.issues.length });
        next(new HttpError(400, 'Invalid analytics batch'));
        return;
      }
      next(error);
    }
  },
);

export default router;
