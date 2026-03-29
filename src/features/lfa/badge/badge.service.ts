import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { calculateItemStats } from '../../items/item.blueprint';
import { BADGE_SETS } from './badge.blueprint';
import { ActiveBadgeView, BadgeStatusView, SetItemStatus } from './badge.types';

/**
 * Kullanıcının badge durumunu hesaplar.
 * Equipped item'ları kontrol eder ve set tamamlanmışsa badge bilgisini döndürür.
 */
export async function getBadgeStatus(userId: string): Promise<BadgeStatusView> {
  try {
    logger.debug('badge.status.start', { userId });

    // Kullanıcının LFA'da equipped tüm item kodlarını çek
    const equippedItems = await prisma.userItemEquipment.findMany({
      where: { userId, gameSlug: 'lfa' },
      include: {
        userItem: {
          include: { item: { select: { itemCode: true } } },
        },
      },
    });

    const equippedCodes = new Set(equippedItems.map(e => e.userItem.item.itemCode));

    // Şu an tek set var, ama ileride genişletilebilir
    const setDef = BADGE_SETS[0];

    const setItems: SetItemStatus[] = setDef.requiredItemCodes.map(code => ({
      itemCode: code,
      equipped: equippedCodes.has(code),
    }));

    const setComplete = setDef.requiredItemCodes.every(code => equippedCodes.has(code));

    let activeBadge: ActiveBadgeView | null = null;

    if (setComplete) {
      const passives = calculateItemStats(setDef.badge.itemCode, setDef.badge.paragonLevel);
      activeBadge = {
        setId: setDef.setId,
        itemCode: setDef.badge.itemCode,
        displayName: setDef.badge.displayName,
        description: setDef.badge.description,
        passives: passives ?? {},
      };
    }

    logger.info('badge.status.success', {
      userId,
      setComplete,
      equippedCount: equippedCodes.size,
      activeBadge: activeBadge?.itemCode ?? null,
    });

    return { setComplete, setItems, activeBadge };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Badge');
  }
}

/**
 * Kullanıcının aktif badge pasif efektlerini döndürür.
 * claimLfa() içinden çağrılır. Badge yoksa null döner.
 */
export async function getActiveBadgePassives(
  userId: string,
): Promise<Record<string, number> | null> {
  try {
    const status = await getBadgeStatus(userId);
    if (!status.activeBadge) return null;
    return status.activeBadge.passives;
  } catch (error) {
    logger.warn('badge.passives.error', { userId, error });
    return null;
  }
}
