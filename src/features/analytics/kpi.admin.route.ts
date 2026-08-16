/**
 * Ö-5 — KPI OKUMA UCU (2026-08-15). `/admin` katında yaşar: global
 * `authenticator` (app.ts) /analytics'i Bearer'a kilitler; bu uç ise
 * operasyon aracıdır ve daily-challenge admin ucuyla AYNI kapıyı kullanır
 * (X-Admin-Secret == ADMIN_API_SECRET; env yoksa uç kapalı).
 * "İlk kohort ölçüsüz karşılanamaz" sözleşmesinin son halkası:
 * rollupDailyKpi'nin gecelik serisi + canlı MONEY IN özeti tek uçtan.
 */
import { Router } from 'express';
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { computeFunnel } from './funnel.service';

const router = Router();

router.get('/kpi', async (req, res, next) => {
  try {
    const expected = process.env.ADMIN_API_SECRET;
    if (!expected || req.headers['x-admin-secret'] !== expected) {
      throw new HttpError(401, 'Unauthorized');
    }
    const days = Math.min(Math.max(parseInt(String(req.query.days ?? '14'), 10) || 14, 1), 60);

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const [series, dauToday, userTotal, userVerified, preRegPending, preRegCompleted, purchases] =
      await Promise.all([
        prisma.configuration.findMany({
          where: { key: { startsWith: 'kpi:daily:' } },
          orderBy: { key: 'desc' },
          take: days,
        }),
        prisma.analyticsEvent.findMany({
          where: { createdAt: { gte: todayStart }, userId: { not: null } },
          distinct: ['userId'],
          select: { userId: true },
        }),
        prisma.user.count(),
        prisma.user.count({ where: { isVerified: true } }),
        prisma.preRegistrationRequest.count({ where: { status: 'PENDING' } }),
        prisma.preRegistrationRequest.count({ where: { status: 'COMPLETED' } }),
        prisma.purchase.aggregate({
          where: { status: 'COMPLETED' },
          _count: true,
          _sum: { priceUsd: true },
        }),
      ]);

    // KİŞİ BAZLI HUNİ (2026-08-16) — bu uç ham SAYI döndürüyordu ve dört
    // sayının hiçbirini vermiyordu. `events.store_view = 23` bir kişinin 23
    // kez bakması olabilir; nitekim öyleydi (3 kişi). Oran KÜMEDEN hesaplanır.
    const funnel = await computeFunnel(
      req.query.funnelDays ? Number(req.query.funnelDays) : undefined,
    );

    res.send({
      ok: true,
      funnel,
      live: {
        dauToday: dauToday.length,
        users: { total: userTotal, verified: userVerified },
        preRegistrations: { pending: preRegPending, completed: preRegCompleted },
        purchases: {
          completed: purchases._count,
          revenueUsd: Number(purchases._sum.priceUsd ?? 0),
        },
      },
      days: series.map(r => r.data),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
