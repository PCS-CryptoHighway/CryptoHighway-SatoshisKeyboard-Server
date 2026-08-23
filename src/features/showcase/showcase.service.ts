import prisma from '../../core/config/db';
import { showcaseSlotsFor } from '../user/cosmetic-purchase.service';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { getBadgeStatus } from '../lfa/badge/badge.service';

export async function getShowcase(userId: string) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { showcase: true },
    });

    if (!user) throw new HttpError(404, 'User not found');

    // Badge durumunu kontrol et (slot 1 için)
    const badgeStatus = await getBadgeStatus(userId);

    // Showcase item'larını çek
    let showcaseItems: any[] = [];
    if (user.showcase.length) {
      const userItems = await prisma.userItem.findMany({
        where: {
          id: { in: user.showcase },
          userId: userId,
        },
        include: {
          item: true,
        },
      });

      const itemMap = new Map(userItems.map(i => [i.id, i]));
      const orderedItems = user.showcase.map(id => itemMap.get(id)).filter(Boolean);
      showcaseItems = orderedItems.map(entry => {
        if (!entry) return null;
        return {
          id: entry.id,
          itemId: entry.itemId,
          quantity: entry.quantity,
          level: entry.level,
          name: entry.item.name,
          imageUrl: entry.item.imageUrl,
        };
      });
    }

    return {
      badge: badgeStatus.activeBadge
        ? {
            setComplete: badgeStatus.setComplete,
            ...badgeStatus.activeBadge,
          }
        : {
            setComplete: badgeStatus.setComplete,
            setItems: badgeStatus.setItems,
          },
      items: showcaseItems,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Showcase.get');
  }
}

export async function updateShowcase(userId: string, itemIds: string[]) {
  try {
    if (!Array.isArray(itemIds)) throw new HttpError(400, 'items must be an array');
    // [52] — TAVAN ARTIK SABİT DEĞİL (2026-08-23). Taban 3 + satın alınan
    // bonus. Sayı burada HARDCODE edilseydi, oyuncu 1.000 Gold öder ve
    // hiçbir şey değişmezdi — bu deponun kayıtlı en pahalı satış kusuru
    // sınıfı ("ödedin ama gelmedi").
    const sahip = await prisma.user.findUnique({
      where: { id: userId },
      select: { showcaseSlotBonus: true },
    });
    if (!sahip) throw new HttpError(404, 'User not found');
    const tavan = showcaseSlotsFor(sahip.showcaseSlotBonus);
    if (itemIds.length > tavan) {
      throw new HttpError(400, `Max ${tavan} items allowed in showcase`);
    }

    if (itemIds.length > 0) {
      const count = await prisma.userItem.count({
        where: {
          id: { in: itemIds },
          userId: userId,
        },
      });
      if (count !== itemIds.length) {
        throw new HttpError(400, 'One or more items do not verify ownership');
      }
    }

    await prisma.user.update({
      where: { id: userId },
      data: { showcase: itemIds },
    });

    return getShowcase(userId);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Showcase.update');
  }
}
