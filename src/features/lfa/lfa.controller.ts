import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { claimLfa, startLfaOnegetsu, submitLfaScore, getUserLfaStats } from './lfa.service';
import { getBadgeStatus } from './badge/badge.service';
import { HttpError } from '../../core/types/error';
import { LeaderboardPeriodType } from '@prisma/client';
import { getEquippedGameItems } from '../user/item/user.item.service';
import { getMemoryCoreByUserId } from '../memoryCore/memoryCore.service';
import { getUserGameItems } from '../user/item/user.item.service';
import { calculateItemStats, ITEM_BLUEPRINTS } from '../items/item.blueprint';
import prisma from '../../core/config/db';

export const claimLfaHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    const command = {
      userId,
      combo: req.body.combo,
    };
    const result = await claimLfa(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};


export const startLfaOnegetsuHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    const command = { userId };
    const result = await startLfaOnegetsu(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const submitLfaScoreHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    const { score, mr } = req.body;
    const command = {
      userId,
      score,
      mr,
    };
    const result = await submitLfaScore(command);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getUserLfaStatsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const { periodType } = req.query;
    const stats = await getUserLfaStats(userId, periodType as LeaderboardPeriodType);
    res.json({ data: stats });
  } catch (error) {
    next(error);
  }
};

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
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }

    // Tüm verileri paralel çek
    const [memoryCore, equippedItems, gameItems, badgeStatus, lfaStats] = await Promise.all([
      getMemoryCoreByUserId(userId).catch(() => null),
      getEquippedGameItems(userId, 'lfa').catch(() => []),
      getUserGameItems(userId, 'lfa').catch(() => []),
      getBadgeStatus(userId),
      getUserLfaStats(userId, 'DAILY'),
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
          stats: lfaStats,
        },
        blueprints: allBlueprints,
      },
    });
  } catch (error) {
    next(error);
  }
};
