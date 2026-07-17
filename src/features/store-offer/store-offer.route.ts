/**
 * Store Offers — FAZ-1 (Genesis Founder penceresi).
 *
 *   GET /store-offers/founder → mevcut kullanıcı için Founder teklifi:
 *     { available, pack?, windowEndsAt?, serverNow }
 *
 * Kurallar (master plan guardrail'leri):
 *  - OFFERS_ENABLED flag'i kapalıysa HERKESE available:false (dark-launch).
 *  - Pencere GERÇEK: user.createdAt + founderWindowHours (server saati) —
 *    istemci asla sahte sayaç üretmez; reinstall pencereyi sıfırlamaz.
 *  - Non-consumable: kullanıcı paketi daha önce aldıysa available:false.
 */

import { Router, Response, NextFunction } from 'express';
import prisma from '../../core/config/db';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';

const router = Router();

const FOUNDER_PACK_KEY = 'genesis_founder';

router.get('/founder', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    const serverNow = new Date();
    const unavailable = { available: false as const, serverNow: serverNow.toISOString() };

    const flags = await evaluateFlagsForUser(userId);
    if (!flags.OFFERS_ENABLED?.enabled) {
      res.status(200).json({ data: unavailable });
      return;
    }

    const pack = await prisma.packDefinition.findUnique({
      where: { key: FOUNDER_PACK_KEY },
    });
    if (!pack || !pack.active) {
      res.status(200).json({ data: unavailable });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    });
    if (!user) throw new HttpError(404, 'User not found');

    // Pencere: createdAt + N saat (server-side; client saati güvenilmez).
    let windowEndsAt: Date | null = null;
    if (pack.founderWindowHours != null) {
      windowEndsAt = new Date(
        user.createdAt.getTime() + pack.founderWindowHours * 60 * 60 * 1000,
      );
      if (serverNow >= windowEndsAt) {
        res.status(200).json({ data: unavailable });
        return;
      }
    }

    // Non-consumable: daha önce alınmışsa gösterme (Purchase kaydı kesin kaynak).
    const purchased = await prisma.purchase.findFirst({
      where: {
        userId,
        status: 'COMPLETED',
        type: 'PACK',
      },
      select: { id: true },
    });
    if (purchased) {
      res.status(200).json({ data: unavailable });
      return;
    }

    res.status(200).json({
      data: {
        available: true,
        serverNow: serverNow.toISOString(),
        windowEndsAt: windowEndsAt?.toISOString() ?? null,
        pack: {
          key: pack.key,
          appleProductId: pack.appleProductId,
          name: pack.name,
          description: pack.description,
          gold: pack.gold,
          items: pack.itemsJson ?? [],
          priceUsd: pack.priceUsd,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
