/**
 * Veteran yaldızlama (Ryu Etkisi backlog → canlı).
 *
 * KURAL: yaldız SATIN ALINAMAZ — yalnız kullanımla kazanılır (Star Levels
 * dersi; kazanılan dil satın alınandan ayrışır). Kullanım sinyali:
 * kimlik-hattı item'ı TAKILIYKEN tamamlanan Omegatsu chain'i.
 *
 * LFA mekaniğine SIFIR temas: sayaç, drop teslimi TAMAMLANDIKTAN sonra
 * fire-and-forget çağrılır; hata drop yolunu asla etkilemez. Drop/combo
 * matematiği okunmaz ve değiştirilmez.
 */

import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';

const IDENTITY_PREFIXES = ['BUSHIDO_', 'TEMPEST_', 'TETSU_'] as const;

/** Yaldız eşiği — takılıyken 25 tamamlanmış Omegatsu chain'i. */
export const GILD_THRESHOLD = 25;

export async function registerIdentityMasteryTick(userId: string): Promise<void> {
  try {
    const equipped = await prisma.userItemEquipment.findMany({
      where: {
        userId,
        userItem: {
          item: {
            OR: IDENTITY_PREFIXES.map(p => ({ itemCode: { startsWith: p } })),
          },
        },
      },
      select: { userItemId: true },
    });
    if (equipped.length === 0) return;

    const ids = equipped.map(e => e.userItemId);
    await prisma.userItem.updateMany({
      where: { id: { in: ids } },
      data: { masteryCount: { increment: 1 } },
    });

    // Eşiği yeni aşanları kalıcı yaldızla (idempotent — gildedAt null guard).
    const gilded = await prisma.userItem.updateMany({
      where: { id: { in: ids }, gildedAt: null, masteryCount: { gte: GILD_THRESHOLD } },
      data: { gildedAt: new Date() },
    });
    if (gilded.count > 0) {
      logger.info('identity.mastery.gilded', { userId, count: gilded.count });
    }
  } catch (err) {
    // Kozmetik sayaç — hatası asla yukarı taşmaz.
    logger.warn('identity.mastery.tick_failed', { userId, err: String(err) });
  }
}
