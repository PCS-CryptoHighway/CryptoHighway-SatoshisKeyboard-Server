import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { getBadgeStatus } from './badge/badge.service';
import { HttpError } from '../../core/types/error';
import { getEquippedGameItems } from '../user/item/user.item.service';
import { getMemoryCoreByUserId } from '../memoryCore/memoryCore.service';
import { getUserGameItems } from '../user/item/user.item.service';
import { calculateItemStats, ITEM_BLUEPRINTS } from '../items/item.blueprint';
import prisma from '../../core/config/db';

/**
 * Badge durumunu döndürür: set tamamlandı mı, pasifler neler.
 */
export const getBadgeStatusHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const status = await getBadgeStatus(userId);
    const response = {
      ...status,
      activeBadge: status.activeBadge ? {
        ...status.activeBadge,
        passives: Object.entries(status.activeBadge.passives).map(([key, value]) => ({ key, value })),
      } : null,
    };
    res.json({ data: response });
  } catch (error) {
    next(error);
  }
};

/**
 * Debug/Test endpoint — tüm kullanıcı LFA verilerini toplu döndürür.
 * Sadece development modda çalışır.
 */
export const getLfaDebugHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    // GÜVENLİK (audit HIGH): docstring 'sadece development modda çalışır' diyordu ama
    // gate YOKTU → prod'da iç LFA state'i (memoryCore/badge/internal) ifşa oluyordu.
    // Docstring'i gerçeğe çevir: prod'da kapalı.
    if (process.env.NODE_ENV === 'production') {
      throw new HttpError(404, 'Not found');
    }
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }

    // Tüm verileri paralel çek
    const [memoryCore, equippedItems, gameItems, badgeStatus] = await Promise.all([
      getMemoryCoreByUserId(userId).catch(() => null),
      getEquippedGameItems(userId, 'lfa').catch(() => []),
      getUserGameItems(userId, 'lfa').catch(() => []),
      getBadgeStatus(userId),
    ]);

    // Her equipped item'in stat'larını hesapla
    const equippedWithStats = await Promise.all(
      equippedItems.map(async (item) => {
        const userItem = await prisma.userItem.findFirst({
          where: { userId, item: { itemCode: item.itemCode } },
          select: { level: true },
        });
        const stats = calculateItemStats(item.itemCode, userItem?.level ?? 0);
        return {
          ...item,
          level: userItem?.level ?? 0,
          currentStats: stats,
        };
      }),
    );

    // Blueprint tanımlı tüm itemlerin base + paragon 1000 statlarını göster
    const allBlueprints = Object.entries(ITEM_BLUEPRINTS).map(([code, bp]) => ({
      itemCode: code,
      baseStats: bp.baseStats,
      statsAtLevel0: calculateItemStats(code, 0),
      statsAtLevel10: calculateItemStats(code, 10),
      statsAtParagon1000: calculateItemStats(code, 1000),
    }));

    res.json({
      data: {
        userId,
        memoryCore: memoryCore ? {
          id: memoryCore.id,
          p1xBalance: memoryCore.p1xBalance?.toString(),
          p1xReserved: memoryCore.p1xReserved?.toString(),
        } : null,
        lfa: {
          equippedItems: equippedWithStats,
          availableGameItems: gameItems,
          badge: badgeStatus,
        },
        blueprints: allBlueprints,
      },
    });
  } catch (error) {
    next(error);
  }
};
